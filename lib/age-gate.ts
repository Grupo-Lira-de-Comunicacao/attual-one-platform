export const AGE_GATE_COOKIE_NAME = "attual_age_18";
export const AGE_GATE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 dias

export function ageGateStorageKey(slug: string): string {
  return `attual-one:${slug}:age18`;
}

export function hasAgeGateCookie(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(";")
    .some((part) => part.trim() === `${AGE_GATE_COOKIE_NAME}=1`);
}

export function buildAgeGateCookieValue(isSecure: boolean): string {
  const secureFlag = isSecure ? "; Secure" : "";
  return `${AGE_GATE_COOKIE_NAME}=1; Max-Age=${AGE_GATE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secureFlag}`;
}

/**
 * Sincroniza o estado do gate 18+ entre localStorage e cookie HTTP.
 * Resolve a inconsistencia onde localStorage permanecia ativo apos 24h enquanto o cookie expirava,
 * causando HTTP 403 inesperado no checkout.
 */
export function readAndSyncAgeGate(slug: string): boolean {
  if (typeof window === "undefined") return false;
  const fromStorage = window.localStorage.getItem(ageGateStorageKey(slug)) === "yes";
  const fromCookie = hasAgeGateCookie(document.cookie);
  const confirmed = fromStorage || fromCookie;

  if (confirmed) {
    window.localStorage.setItem(ageGateStorageKey(slug), "yes");
    document.cookie = buildAgeGateCookieValue(window.location.protocol === "https:");
  }

  return confirmed;
}

export function confirmAgeGate(slug: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ageGateStorageKey(slug), "yes");
  document.cookie = buildAgeGateCookieValue(window.location.protocol === "https:");
}
