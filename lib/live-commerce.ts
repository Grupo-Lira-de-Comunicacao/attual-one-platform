export type LiveSessionStatus = "draft" | "live" | "paused" | "ended";
export type LiveEventType = "visit" | "click" | "add_to_cart" | "order";
export type PublicLiveEventType = "visit" | "click";

export interface LiveSessionRecord {
  id: string;
  companyId: string;
  title: string;
  status: LiveSessionStatus;
  highlightedProductId: string | null;
  streamUrl: string | null;
  revision: number;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicLiveProduct {
  id: string;
  name: string;
  description: string | null;
  price: number;
  promotionalPrice?: number;
  imageUrl?: string;
  videoUrl?: string;
  status: string;
}

export interface PublicLivePayload {
  storeSlug: string;
  storeName: string;
  session: {
    id: string;
    title: string;
    status: "live" | "paused";
    streamUrl: string | null;
    revision: number;
    startedAt: string | null;
  } | null;
  highlightedProduct: PublicLiveProduct | null;
}

const VALID_TRANSITIONS: Record<LiveSessionStatus, ReadonlySet<LiveSessionStatus>> = {
  draft: new Set(["draft", "live", "ended"]),
  live: new Set(["live", "paused", "ended"]),
  paused: new Set(["paused", "live", "ended"]),
  ended: new Set(["ended"]),
};

export const LIVE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const LIVE_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isLiveSessionStatus(value: unknown): value is LiveSessionStatus {
  return value === "draft" || value === "live" || value === "paused" || value === "ended";
}

export function isPublicLiveEventType(value: unknown): value is PublicLiveEventType {
  return value === "visit" || value === "click";
}

export function canTransitionLiveStatus(from: LiveSessionStatus, to: LiveSessionStatus): boolean {
  return VALID_TRANSITIONS[from]?.has(to) ?? false;
}

/**
 * Permite apenas URLs HTTPS externas sem credenciais embutidas, bloqueando hosts locais/privados.
 */
export function sanitizeLiveStreamUrl(raw: unknown): string | null | "invalid" {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string") return "invalid";
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) return "invalid";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return "invalid";
    if (parsed.username || parsed.password) return "invalid";
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local") ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return "invalid";
    }
    return parsed.toString();
  } catch {
    return "invalid";
  }
}

export function normalizeSessionTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2 || trimmed.length > 140) return null;
  return trimmed;
}
