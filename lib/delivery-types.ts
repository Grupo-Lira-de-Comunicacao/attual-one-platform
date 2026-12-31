export type DeliveryStatus = "pending" | "assigned" | "ready" | "out_for_delivery" | "delivered" | "cancelled";
export type AgeHandoffStatus = "not_required" | "document_required" | "verified";

export type DeliveryRatingTag =
  | "Entrega rápida"
  | "Pedido quente"
  | "Bem embalado"
  | "Motoboy educado"
  | "Atrasou"
  | "Item incorreto";

export const DELIVERY_RATING_TAGS: DeliveryRatingTag[] = [
  "Entrega rápida",
  "Pedido quente",
  "Bem embalado",
  "Motoboy educado",
  "Atrasou",
  "Item incorreto",
];

export type DeliveryRatingSummary = {
  rating: number;
  tags: string[];
  comment?: string;
  createdAt: string;
};

/**
 * Perfil público do motoboy exibido na tela "SIGA SUA ENTREGA" (estilo Uber).
 * LGPD: WhatsApp/telefone pessoal NUNCA é incluído aqui.
 * Instagram só aparece quando show_instagram_publicly === true.
 */
export type PublicDriverProfile = {
  name: string;
  photoUrl?: string;
  vehicleModel?: string;
  vehicleColor?: string;
  vehiclePlate?: string;
  instagram?: string;
};

export type DeliveryDriver = {
  id: string;
  company_id: string;
  name: string;
  phone: string | null;
  photo_url: string | null;
  vehicle_model: string | null;
  vehicle_color: string | null;
  vehicle_plate: string | null;
  instagram: string | null;
  show_instagram_publicly: boolean;
  active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type PublicDeliveryTracking = {
  orderNumber: number;
  orderStatus: string;
  deliveryStatus: DeliveryStatus;
  storeName: string;
  storeSlug: string;
  driverName?: string;
  driverProfile?: PublicDriverProfile;
  currentLocation?: { lat: number; lng: number; accuracy?: number; updatedAt: string };
  destination?: { street?: string; number?: string; district?: string; city?: string };
  updatedAt: string;
  rating?: DeliveryRatingSummary;
};

export type DriverDeliveryItem = {
  productName: string;
  quantity: number;
  note?: string;
};

export type DriverDelivery = PublicDeliveryTracking & {
  customerName: string;
  customerPhone?: string;
  driverPhone?: string;
  driverToken: string;
  requiresAgeDocument?: boolean;
  ageHandoffStatus?: AgeHandoffStatus;
  orderTotalCents?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  items?: DriverDeliveryItem[];
};
