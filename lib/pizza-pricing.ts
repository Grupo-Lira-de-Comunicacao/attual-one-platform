export type PizzaHalfPriceRule = "highest" | "average";

export function pizzaHalfPrice(first: number, second: number, rule: PizzaHalfPriceRule = "highest"): number {
  const a = Math.round(first * 100), b = Math.round(second * 100);
  return (rule === "average" ? Math.round((a + b) / 2) : Math.max(a, b)) / 100;
}

export function pizzaRuleForStore(slug: string, profileRule: unknown): PizzaHalfPriceRule {
  return slug === "padaria-conquista" && profileRule === "average" ? "average" : "highest";
}
