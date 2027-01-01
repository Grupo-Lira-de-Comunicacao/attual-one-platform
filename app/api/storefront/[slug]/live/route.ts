import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

import {
  isPublicLiveEventType,
  LIVE_SLUG_PATTERN,
  LIVE_UUID_PATTERN,
  type PublicLivePayload,
} from "@/lib/live-commerce";
import { evaluateWeeklyPromotionPrice } from "@/lib/storefront-promotions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Live Commerce público não configurado.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function GET(_request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!LIVE_SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ error: "Loja inválida." }, { status: 400 });
  }

  try {
    const client = adminClient();
    const { data: company, error: companyError } = await client
      .from("companies")
      .select("id,name,slug,public_store_enabled,public_profile,timezone")
      .eq("slug", slug)
      .eq("public_store_enabled", true)
      .is("deleted_at", null)
      .maybeSingle();

    if (companyError) throw companyError;
    if (!company) {
      return NextResponse.json({ error: "Loja não encontrada." }, { status: 404 });
    }

    const { data: session, error: sessionError } = await client
      .from("live_sessions")
      .select("id,title,status,highlighted_product_id,stream_url,revision,started_at")
      .eq("company_id", company.id)
      .in("status", ["live", "paused"])
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (sessionError) throw sessionError;

    let highlightedProduct: PublicLivePayload["highlightedProduct"] = null;
    if (session?.highlighted_product_id) {
      const { data: product, error: productError } = await client
        .from("products")
        .select("id,name,description,price_cents,promotional_price_cents,image_url,video_url,sku,status,is_public")
        .eq("company_id", company.id)
        .eq("id", session.highlighted_product_id)
        .eq("is_public", true)
        .is("deleted_at", null)
        .maybeSingle();

      if (productError) throw productError;
      if (product) {
        const profile = asRecord(company.public_profile);
        const promo =
          evaluateWeeklyPromotionPrice(profile, product.sku, company.timezone ?? "America/Sao_Paulo") ??
          (product.promotional_price_cents == null ? undefined : product.promotional_price_cents / 100);
        highlightedProduct = {
          id: String(product.id),
          name: String(product.name),
          description: product.description ? String(product.description) : null,
          price: Number(product.price_cents) / 100,
          promotionalPrice: promo,
          imageUrl: product.image_url ? String(product.image_url) : undefined,
          videoUrl: product.video_url ? String(product.video_url) : undefined,
          status: String(product.status),
        };
      }
    }

    const payload: PublicLivePayload = {
      storeSlug: String(company.slug),
      storeName: String(company.name),
      session: session
        ? {
            id: String(session.id),
            title: String(session.title),
            status: session.status as "live" | "paused",
            streamUrl: session.stream_url ? String(session.stream_url) : null,
            revision: Number(session.revision),
            startedAt: session.started_at ? String(session.started_at) : null,
          }
        : null,
      highlightedProduct,
    };

    const response = NextResponse.json(payload);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[storefront-live] falha ao ler sessão", error instanceof Error ? error.message : "erro desconhecido");
    return NextResponse.json({ error: "Live temporariamente indisponível." }, { status: 503 });
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!LIVE_SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ error: "Loja inválida." }, { status: 400 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = asRecord(await request.json());
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  const eventType = body.eventType;
  const productId = typeof body.productId === "string" && body.productId.trim() ? body.productId.trim() : null;

  if (!LIVE_UUID_PATTERN.test(sessionId) || !isPublicLiveEventType(eventType)) {
    return NextResponse.json({ error: "Evento inválido." }, { status: 400 });
  }
  if (productId && !LIVE_UUID_PATTERN.test(productId)) {
    return NextResponse.json({ error: "Produto inválido." }, { status: 400 });
  }

  try {
    const client = adminClient();
    const { data: company } = await client
      .from("companies")
      .select("id")
      .eq("slug", slug)
      .eq("public_store_enabled", true)
      .is("deleted_at", null)
      .maybeSingle();

    if (!company?.id) {
      return NextResponse.json({ error: "Loja não encontrada." }, { status: 404 });
    }

    const { data: session } = await client
      .from("live_sessions")
      .select("id,status")
      .eq("id", sessionId)
      .eq("company_id", company.id)
      .in("status", ["live", "paused"])
      .is("deleted_at", null)
      .maybeSingle();

    if (!session?.id) {
      return NextResponse.json({ error: "Sessão não está ativa." }, { status: 409 });
    }

    const { error: insertError } = await client.from("live_session_events").insert({
      company_id: company.id,
      session_id: session.id,
      product_id: productId,
      event_type: eventType,
    });
    if (insertError) throw insertError;

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("[storefront-live] falha ao registrar evento", error instanceof Error ? error.message : "erro desconhecido");
    return NextResponse.json({ error: "Não foi possível registrar o evento." }, { status: 503 });
  }
}
