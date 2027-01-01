import { NextRequest, NextResponse } from "next/server";

import {
  canTransitionLiveStatus,
  isLiveSessionStatus,
  LIVE_UUID_PATTERN,
  normalizeSessionTitle,
  sanitizeLiveStreamUrl,
  type LiveSessionStatus,
} from "@/lib/live-commerce";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

async function requireMember(companyId: string) {
  if (!LIVE_UUID_PATTERN.test(companyId)) {
    return { ok: false as const, response: NextResponse.json({ error: "Empresa inválida." }, { status: 400 }) };
  }
  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { ok: false as const, response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  }
  const { data: membership } = await supabase
    .from("company_memberships")
    .select("company_id")
    .eq("company_id", companyId)
    .eq("user_id", userData.user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!membership?.company_id) {
    return { ok: false as const, response: NextResponse.json({ error: "Empresa não autorizada." }, { status: 403 }) };
  }
  return { ok: true as const, supabase };
}

export async function GET(request: NextRequest) {
  const companyId = request.nextUrl.searchParams.get("companyId")?.trim() ?? "";
  const auth = await requireMember(companyId);
  if (!auth.ok) return auth.response;

  const { data: sessions, error } = await auth.supabase
    .from("live_sessions")
    .select("id,company_id,title,status,highlighted_product_id,stream_url,revision,started_at,ended_at,created_at,updated_at")
    .eq("company_id", companyId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("[live-sessions] falha ao listar", error.message);
    return NextResponse.json({ error: "Não foi possível carregar as sessões." }, { status: 503 });
  }

  const rows = sessions ?? [];
  const sessionIds = rows.map((s) => String(s.id));
  const counts: Record<string, { visits: number; clicks: number }> = {};

  if (sessionIds.length > 0) {
    const { data: events } = await auth.supabase
      .from("live_session_events")
      .select("session_id,event_type")
      .eq("company_id", companyId)
      .in("session_id", sessionIds);

    for (const ev of events ?? []) {
      const sid = String(ev.session_id);
      if (!counts[sid]) counts[sid] = { visits: 0, clicks: 0 };
      if (ev.event_type === "visit") counts[sid].visits += 1;
      if (ev.event_type === "click") counts[sid].clicks += 1;
    }
  }

  return NextResponse.json({
    sessions: rows.map((s) => ({
      ...s,
      metrics: counts[String(s.id)] ?? { visits: 0, clicks: 0 },
    })),
  });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = asRecord(await request.json());
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const companyId = typeof body.companyId === "string" ? body.companyId.trim() : "";
  const auth = await requireMember(companyId);
  if (!auth.ok) return auth.response;

  const sessionId = typeof body.sessionId === "string" && body.sessionId.trim() ? body.sessionId.trim() : null;

  // Criação de nova sessão
  if (!sessionId) {
    const title = normalizeSessionTitle(body.title);
    if (!title) {
      return NextResponse.json({ error: "Informe um título entre 2 e 140 caracteres." }, { status: 400 });
    }
    const streamUrl = sanitizeLiveStreamUrl(body.streamUrl);
    if (streamUrl === "invalid") {
      return NextResponse.json({ error: "streamUrl precisa ser uma URL HTTPS externa válida." }, { status: 400 });
    }
    const { data, error } = await auth.supabase
      .from("live_sessions")
      .insert({
        company_id: companyId,
        title,
        stream_url: streamUrl,
        status: "draft",
        revision: 1,
      })
      .select("id,company_id,title,status,highlighted_product_id,stream_url,revision,started_at,ended_at,created_at,updated_at")
      .single();

    if (error) {
      console.error("[live-sessions] falha ao criar", error.message);
      return NextResponse.json({ error: "Não foi possível criar a sessão." }, { status: 503 });
    }
    return NextResponse.json({ session: data }, { status: 201 });
  }

  // Atualização de sessão existente (status, destaque ou streamUrl)
  if (!LIVE_UUID_PATTERN.test(sessionId)) {
    return NextResponse.json({ error: "Sessão inválida." }, { status: 400 });
  }

  const { data: existing, error: readError } = await auth.supabase
    .from("live_sessions")
    .select("id,company_id,status,revision,started_at,ended_at")
    .eq("id", sessionId)
    .eq("company_id", companyId)
    .is("deleted_at", null)
    .maybeSingle();

  if (readError) {
    return NextResponse.json({ error: "Não foi possível ler a sessão." }, { status: 503 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Sessão não encontrada." }, { status: 404 });
  }

  const patch: Record<string, unknown> = {
    revision: Number(existing.revision) + 1,
    updated_at: new Date().toISOString(),
  };

  if (body.status !== undefined) {
    if (!isLiveSessionStatus(body.status)) {
      return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    }
    const currentStatus = existing.status as LiveSessionStatus;
    if (!canTransitionLiveStatus(currentStatus, body.status)) {
      return NextResponse.json({ error: `Transição inválida: ${currentStatus} -> ${body.status}.` }, { status: 409 });
    }
    patch.status = body.status;
    if (body.status === "live" && !existing.started_at) {
      patch.started_at = new Date().toISOString();
    }
    if (body.status === "ended" && !existing.ended_at) {
      patch.ended_at = new Date().toISOString();
    }
  }

  if (body.highlightedProductId !== undefined) {
    if (body.highlightedProductId === null || body.highlightedProductId === "") {
      patch.highlighted_product_id = null;
    } else if (typeof body.highlightedProductId === "string" && LIVE_UUID_PATTERN.test(body.highlightedProductId)) {
      const { data: product } = await auth.supabase
        .from("products")
        .select("id")
        .eq("id", body.highlightedProductId)
        .eq("company_id", companyId)
        .is("deleted_at", null)
        .maybeSingle();
      if (!product?.id) {
        return NextResponse.json({ error: "Produto não pertence a esta empresa." }, { status: 404 });
      }
      patch.highlighted_product_id = product.id;
    } else {
      return NextResponse.json({ error: "highlightedProductId inválido." }, { status: 400 });
    }
  }

  if (body.streamUrl !== undefined) {
    const streamUrl = sanitizeLiveStreamUrl(body.streamUrl);
    if (streamUrl === "invalid") {
      return NextResponse.json({ error: "streamUrl precisa ser uma URL HTTPS externa válida." }, { status: 400 });
    }
    patch.stream_url = streamUrl;
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("live_sessions")
    .update(patch)
    .eq("id", sessionId)
    .eq("company_id", companyId)
    .select("id,company_id,title,status,highlighted_product_id,stream_url,revision,started_at,ended_at,created_at,updated_at")
    .single();

  if (updateError) {
    console.error("[live-sessions] falha ao atualizar", updateError.message);
    return NextResponse.json({ error: "Não foi possível atualizar a sessão." }, { status: 503 });
  }
  return NextResponse.json({ session: updated });
}
