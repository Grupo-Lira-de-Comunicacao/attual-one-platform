import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { toPublicDriverProfile } from "../lib/delivery-server.ts";

test("toPublicDriverProfile oculta telefone pessoal e respeita opt-in do Instagram (LGPD)", () => {
  const withoutOptIn = toPublicDriverProfile({
    name: "Carlos Eduardo",
    phone: "12999990000",
    photo_url: "https://example.com/carlos.jpg",
    vehicle_model: "Honda Fan 160",
    vehicle_color: "Vermelha",
    vehicle_plate: "abc-1d23",
    instagram: "@carlos.entregas",
    show_instagram_publicly: false,
  });

  assert.equal(withoutOptIn?.name, "Carlos Eduardo");
  assert.equal(withoutOptIn?.vehiclePlate, "ABC-1D23");
  assert.equal(withoutOptIn?.instagram, undefined);
  assert.equal("phone" in (withoutOptIn ?? {}), false);

  const withOptIn = toPublicDriverProfile({
    name: "Carlos Eduardo",
    phone: "12999990000",
    instagram: "@carlos.entregas",
    show_instagram_publicly: true,
  });
  assert.equal(withOptIn?.instagram, "carlos.entregas");
  assert.equal("phone" in (withOptIn ?? {}), false);
});

test("migration de delivery_drivers ativa RLS por empresa e revoga anon", () => {
  const sql = fs.readFileSync("supabase/migrations/202612300004_delivery_drivers.sql", "utf8");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /is_company_member\(company_id\)/i);
  assert.match(sql, /revoke all on table public\.delivery_drivers from public, anon/i);
  assert.match(sql, /show_instagram_publicly boolean not null default false/i);
});
