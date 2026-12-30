import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pizzaHalfPrice, pizzaRuleForStore } from "../lib/pizza-pricing.ts";

test("Padaria charges the average of the two prices", () => {
  assert.equal(pizzaHalfPrice(40, 50, "average"), 45);
  assert.equal(pizzaHalfPrice(50, 40, "average"), 45);
  assert.equal(pizzaHalfPrice(29.90, 49.90, "average"), 39.90);
});
test("rounds half cents upward, works with promo and zero prices", () => {
  assert.equal(pizzaHalfPrice(30, 30.01, "average"), 30.01);
  assert.equal(pizzaHalfPrice(0.01, 0.02, "average"), 0.02);
  assert.equal(pizzaHalfPrice(29.90, 40.99, "average"), 35.45);
  assert.equal(pizzaHalfPrice(0, 0.01, "average"), 0.01);
});
test("existing stores retain the highest price, even if another profile says average", () => {
  assert.equal(pizzaRuleForStore("padaria-conquista", "average"), "average");
  assert.equal(pizzaRuleForStore("padaria-conquista", "highest"), "highest");
  assert.equal(pizzaRuleForStore("other-store", "average"), "highest");
  assert.equal(pizzaRuleForStore("padaria-conquista", undefined), "highest");
  assert.equal(pizzaHalfPrice(40, 50), 50);
});
test("migration uses identical tenant-scoped calculation at public subtotal and persistence", () => {
  const sql=readFileSync(new URL("../supabase/migrations/202612300001_padaria_pizza_average.sql", import.meta.url),"utf8");
  const scopedRule="case when v_company.slug = 'padaria-conquista' and v_company.public_profile ->> 'pizza_half_price_rule' = 'average' then round((v_unit::numeric + v_second_unit::numeric) / 2)::integer else greatest(v_unit, v_second_unit) end";
  assert.equal(sql.split(scopedRule).length-1,2);
  assert.match(sql,/v_unit := round\(\(v_unit::numeric\+v_second_unit::numeric\)\/2\)::integer/);
  assert.match(sql,/revoke all on function public\.padaria_configure_admin_pizza\(uuid,jsonb\) from public, anon/);
  assert.match(sql,/where slug='padaria-conquista' and deleted_at is null and public_profile->>'pizza_configurator_enabled'='true';/);
});
