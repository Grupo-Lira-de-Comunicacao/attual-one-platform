import { createClient } from "@supabase/supabase-js";
import type {
  DeliveryRatingSummary,
  DriverDelivery,
  DriverDeliveryItem,
  PublicDeliveryTracking,
  PublicDriverProfile,
} from "@/lib/delivery-types";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validDeliveryToken(token: string) {
  return uuidPattern.test(token);
}

export function deliveryAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Delivery service not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function addressRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function sanitizeInstagramHandle(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9._]/g, "");
  return cleaned ? cleaned.slice(0, 40) : undefined;
}

/**
 * Converte um registro de delivery_drivers em perfil público seguro (LGPD).
 * Telefone/WhatsApp pessoal nunca é retornado; Instagram apenas com opt-in explícito.
 */
export function toPublicDriverProfile(row: Record<string, unknown> | null | undefined): PublicDriverProfile | undefined {
  if (!row || typeof row !== "object") return undefined;
  const name = typeof row.name === "string" && row.name.trim() ? row.name.trim() : undefined;
  if (!name) return undefined;
  const optInInstagram = row.show_instagram_publicly === true;
  return {
    name,
    photoUrl: typeof row.photo_url === "string" && row.photo_url.trim() ? row.photo_url.trim() : undefined,
    vehicleModel: typeof row.vehicle_model === "string" && row.vehicle_model.trim() ? row.vehicle_model.trim() : undefined,
    vehicleColor: typeof row.vehicle_color === "string" && row.vehicle_color.trim() ? row.vehicle_color.trim() : undefined,
    vehiclePlate: typeof row.vehicle_plate === "string" && row.vehicle_plate.trim() ? row.vehicle_plate.trim().toUpperCase() : undefined,
    instagram: optInInstagram ? sanitizeInstagramHandle(row.instagram) : undefined,
  };
}

export function toPublicDelivery(
  row: Record<string, unknown>,
  rating?: DeliveryRatingSummary,
  driverProfile?: PublicDriverProfile,
): PublicDeliveryTracking {
  const order = (Array.isArray(row.orders) ? row.orders[0] : row.orders) as Record<string, unknown> | null;
  const company = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as Record<string, unknown> | null;
  const address = addressRecord(order?.delivery_address);
  const lat = typeof row.current_lat === "number" ? row.current_lat : null;
  const lng = typeof row.current_lng === "number" ? row.current_lng : null;
  const location = lat !== null && lng !== null && row.last_location_at
    ? {
        lat,
        lng,
        accuracy: typeof row.accuracy_m === "number" ? row.accuracy_m : undefined,
        updatedAt: String(row.last_location_at),
      }
    : undefined;

  return {
    orderNumber: Number(order?.number ?? 0),
    orderStatus: String(order?.status ?? "new"),
    deliveryStatus: String(row.status ?? "pending") as PublicDeliveryTracking["deliveryStatus"],
    storeName: String(company?.name ?? "Estabelecimento"),
    storeSlug: String(company?.slug ?? ""),
    driverName: driverProfile?.name ?? (typeof row.driver_name === "string" && row.driver_name ? row.driver_name : undefined),
    driverProfile,
    currentLocation: location,
    destination: order?.delivery_address ? {
      street: typeof address.street === "string" ? address.street : undefined,
      number: typeof address.number === "string" ? address.number : undefined,
      district: typeof address.district === "string" ? address.district : undefined,
      city: typeof address.city === "string" ? address.city : undefined,
    } : undefined,
    updatedAt: String(row.updated_at ?? order?.updated_at ?? new Date().toISOString()),
    rating,
  };
}

export function toDriverDelivery(row: Record<string, unknown>): DriverDelivery {
  const order = (Array.isArray(row.orders) ? row.orders[0] : row.orders) as Record<string, unknown> | null;
  const rawItems = Array.isArray(order?.order_items) ? order.order_items : [];
  const items: DriverDeliveryItem[] = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      productName: String(item.product_name ?? "Item"),
      quantity: Math.max(1, Number(item.quantity ?? 1)),
      note: typeof item.note === "string" && item.note.trim() ? item.note.trim() : undefined,
    }));

  return {
    ...toPublicDelivery(row),
    customerName: String(order?.customer_name ?? "Cliente"),
    customerPhone: typeof order?.customer_phone === "string" && order.customer_phone ? order.customer_phone : undefined,
    driverPhone: typeof row.driver_phone === "string" && row.driver_phone ? row.driver_phone : undefined,
    driverToken: String(row.driver_access_token),
    requiresAgeDocument: Boolean(order?.contains_age_restricted_product),
    ageHandoffStatus: typeof order?.age_handoff_status === "string" ? order.age_handoff_status as DriverDelivery["ageHandoffStatus"] : undefined,
    orderTotalCents: typeof order?.total_cents === "number" ? order.total_cents : undefined,
    paymentMethod: typeof order?.payment_method === "string" ? order.payment_method : undefined,
    paymentStatus: typeof order?.payment_status === "string" ? order.payment_status : undefined,
    items,
  };
}

export const deliverySelect = [
  "id","company_id","order_id","status","driver_name","driver_phone",
  "public_tracking_token","driver_access_token","current_lat","current_lng","accuracy_m",
  "last_location_at","assigned_at","started_at","delivered_at","updated_at",
  "orders(number,status,customer_name,customer_phone,delivery_address,contains_age_restricted_product,age_handoff_status,updated_at)",
  "companies(name,slug)",
].join(",");

export const driverDeliverySelect = [
  "id","company_id","order_id","status","driver_name","driver_phone",
  "public_tracking_token","driver_access_token","current_lat","current_lng","accuracy_m",
  "last_location_at","assigned_at","started_at","delivered_at","updated_at",
  "orders(number,status,customer_name,customer_phone,delivery_address,contains_age_restricted_product,age_handoff_status,total_cents,payment_method,payment_status,updated_at,order_items(product_name,quantity,note))",
  "companies(name,slug)",
].join(",");
