import { NextRequest, NextResponse } from "next/server";
import { DELIVERY_RATING_TAGS } from "@/lib/delivery-types";
import { deliveryAdminClient, validDeliveryToken } from "@/lib/delivery-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTags = new Set<string>(DELIVERY_RATING_TAGS);

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!validDeliveryToken(token)) {
    return NextResponse.json({ error: "Rastreamento inválido." }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Escolha uma nota de 1 a 5 estrelas." }, { status: 400 });
  }

  const tags = Array.isArray(body.tags)
    ? Array.from(new Set(body.tags.filter((t): t is string => typeof t === "string" && allowedTags.has(t)))).slice(0, 6)
    : [];

  const comment = typeof body.comment === "string"
    ? body.comment.trim().slice(0, 500) || null
    : null;

  try {
    const client = deliveryAdminClient();
    const { data: delivery, error: deliveryError } = await client
      .from("deliveries")
      .select("id,company_id,order_id,status")
      .eq("public_tracking_token", token)
      .maybeSingle();

    if (deliveryError) throw deliveryError;
    if (!delivery) {
      return NextResponse.json({ error: "Entrega não encontrada." }, { status: 404 });
    }
    if (String(delivery.status) !== "delivered") {
      return NextResponse.json({ error: "A avaliação fica disponível após a conclusão da entrega." }, { status: 409 });
    }

    const { data: inserted, error: insertError } = await client
      .from("delivery_ratings")
      .insert({
        company_id: delivery.company_id,
        delivery_id: delivery.id,
        order_id: delivery.order_id,
        rating,
        tags,
        comment,
      })
      .select("rating,tags,comment,created_at")
      .single();

    if (insertError) {
      if ((insertError as { code?: string }).code === "23505") {
        return NextResponse.json({ error: "Esta entrega já foi avaliada. Obrigado!" }, { status: 409 });
      }
      throw insertError;
    }

    return NextResponse.json({
      rating: {
        rating: Number(inserted.rating),
        tags: Array.isArray(inserted.tags) ? inserted.tags : [],
        comment: inserted.comment ?? undefined,
        createdAt: String(inserted.created_at),
      },
    }, { status: 201 });
  } catch (error) {
    console.error("[delivery-rating:post]", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Não foi possível registrar a avaliação agora." }, { status: 503 });
  }
}
