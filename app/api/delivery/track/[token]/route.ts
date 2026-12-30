import { NextResponse } from "next/server";
import type { DeliveryRatingSummary, PublicDriverProfile } from "@/lib/delivery-types";
import { deliveryAdminClient, deliverySelect, toPublicDelivery, toPublicDriverProfile, validDeliveryToken } from "@/lib/delivery-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!validDeliveryToken(token)) return NextResponse.json({ error: "Rastreamento inválido." }, { status: 400 });

  try {
    const client = deliveryAdminClient();
    const { data, error } = await client
      .from("deliveries")
      .select(deliverySelect)
      .eq("public_tracking_token", token)
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Entrega não encontrada." }, { status: 404 });

    const row = data as unknown as Record<string, unknown>;

    // Busca opcional do perfil público do motoboy (foto, veículo, Instagram com opt-in; nunca telefone).
    let driverProfile: PublicDriverProfile | undefined;
    const { data: driverRef, error: driverRefError } = await client
      .from("deliveries")
      .select("driver_id")
      .eq("id", row.id)
      .maybeSingle();
    const driverId = !driverRefError && driverRef ? (driverRef as unknown as Record<string, unknown>).driver_id : null;
    if (typeof driverId === "string" && driverId) {
      const { data: driverRow, error: driverError } = await client
        .from("delivery_drivers")
        .select("name,photo_url,vehicle_model,vehicle_color,vehicle_plate,instagram,show_instagram_publicly")
        .eq("id", driverId)
        .maybeSingle();
      if (!driverError && driverRow) {
        driverProfile = toPublicDriverProfile(driverRow as unknown as Record<string, unknown>);
      }
    }

    let rating: DeliveryRatingSummary | undefined;
    if (String(row.status) === "delivered") {
      const { data: ratingRow, error: ratingError } = await client
        .from("delivery_ratings")
        .select("rating,tags,comment,created_at")
        .eq("delivery_id", row.id)
        .maybeSingle();
      // Gracefully skip if migration 202612300003 hasn't been applied yet.
      if (!ratingError && ratingRow) {
        const r = ratingRow as unknown as Record<string, unknown>;
        rating = {
          rating: Number(r.rating),
          tags: Array.isArray(r.tags) ? (r.tags as string[]) : [],
          comment: typeof r.comment === "string" && r.comment ? r.comment : undefined,
          createdAt: String(r.created_at),
        };
      }
    }

    const response = NextResponse.json({ tracking: toPublicDelivery(row, rating, driverProfile) });
    response.headers.set("Cache-Control", "no-store, max-age=0");
    return response;
  } catch (error) {
    console.error("[delivery-track]", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Rastreamento temporariamente indisponível." }, { status: 503 });
  }
}
