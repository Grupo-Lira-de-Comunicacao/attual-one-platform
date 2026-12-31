/**
 * Feriados nacionais brasileiros (e pontos facultativos tradicionais de carnaval/corpus christi)
 * para 2026 e 2027, usados na exclusao automatica de promocoes semanais (ex.: Seg-Qui exceto feriados).
 */
export const BRAZIL_HOLIDAYS_2026: readonly string[] = [
  "2026-01-01", // Confraternizacao Universal
  "2026-02-16", // Carnaval (segunda)
  "2026-02-17", // Carnaval (terca)
  "2026-04-03", // Sexta-feira Santa
  "2026-04-21", // Tiradentes
  "2026-05-01", // Dia do Trabalho
  "2026-06-04", // Corpus Christi
  "2026-09-07", // Independencia do Brasil
  "2026-10-12", // Nossa Senhora Aparecida
  "2026-11-02", // Finados
  "2026-11-15", // Proclamacao da Republica
  "2026-11-20", // Dia da Consciencia Negra
  "2026-12-25", // Natal
];

export const BRAZIL_HOLIDAYS_2027: readonly string[] = [
  "2027-01-01", // Confraternizacao Universal
  "2027-02-08", // Carnaval (segunda)
  "2027-02-09", // Carnaval (terca)
  "2027-03-26", // Sexta-feira Santa
  "2027-04-21", // Tiradentes
  "2027-05-01", // Dia do Trabalho
  "2027-05-27", // Corpus Christi
  "2027-09-07", // Independencia do Brasil
  "2027-10-12", // Nossa Senhora Aparecida
  "2027-11-02", // Finados
  "2027-11-15", // Proclamacao da Republica
  "2027-11-20", // Dia da Consciencia Negra
  "2027-12-25", // Natal
];

export const BRAZIL_HOLIDAYS_SET = new Set<string>([
  ...BRAZIL_HOLIDAYS_2026,
  ...BRAZIL_HOLIDAYS_2027,
]);

export function localDateInfo(timeZone: string, referenceDate = new Date()): { weekday: number; date: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday =
    { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[
      value("weekday") as "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun"
    ] ?? 0;
  return { weekday, date: `${value("year")}-${value("month")}-${value("day")}` };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Avalia o preco promocional semanal de um SKU considerando fuso horario da empresa,
 * datas excluidas explicitamente e calendario automatico de feriados nacionais 2026-2027.
 */
export function evaluateWeeklyPromotionPrice(
  profile: Record<string, unknown>,
  sku: string | null,
  timeZone: string,
  referenceDate = new Date()
): number | undefined {
  if (!sku) return undefined;
  const promotion = asRecord(profile.weekly_promotion);
  const price = Number(promotion.price_cents);
  const weekdays = Array.isArray(promotion.weekdays) ? promotion.weekdays.map(Number) : [];
  const eligible = Array.isArray(promotion.eligible_skus)
    ? promotion.eligible_skus.filter((value): value is string => typeof value === "string")
    : [];
  const excluded = Array.isArray(promotion.excluded_dates)
    ? promotion.excluded_dates.filter((value): value is string => typeof value === "string")
    : [];

  if (!Number.isFinite(price) || price < 0 || !eligible.includes(sku)) return undefined;

  const now = localDateInfo(timeZone, referenceDate);
  if (!weekdays.includes(now.weekday)) return undefined;
  if (excluded.includes(now.date)) return undefined;

  // Se a promocao exclui feriados (ou ja possuia lista de datas excluidas de 2026),
  // aplica tambem o calendario nacional de feriados 2026-2027 automaticamente.
  const shouldApplyNationalHolidays =
    promotion.exclude_brazil_holidays === true ||
    (promotion.exclude_brazil_holidays !== false && excluded.length > 0);

  if (shouldApplyNationalHolidays && BRAZIL_HOLIDAYS_SET.has(now.date)) {
    return undefined;
  }

  return price / 100;
}
