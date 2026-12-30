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

export type PublicDeliveryTracking = {
  orderNumber: number;
  orderStatus: string;
  deliveryStatus: DeliveryStatus;
  storeName: string;
  storeSlug: string;
  driverName?: string;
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
