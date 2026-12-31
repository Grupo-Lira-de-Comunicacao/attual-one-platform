import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { toDriverDelivery, toPublicDelivery } from "../lib/delivery-server.ts";

test("toDriverDelivery inclui total, pagamento e itens do pedido sem vazar no rastreamento público", () => {
  const row = {
    id: "del-1",
    company_id: "comp-1",
    order_id: "ord-1",
    status: "delivered",
    driver_name: "Carlos",
    driver_phone: "12999990000",
    driver_access_token: "11111111-1111-4111-8111-111111111111",
    updated_at: "2026-12-30T17:00:00.000Z",
    orders: {
      number: 5,
      status: "completed",
      customer_name: "Luiz",
      customer_phone: "12988887777",
      delivery_address: { street: "Rua A", number: "10", district: "Centro", city: "Caçapava" },
      contains_age_restricted_product: true,
      age_handoff_status: "verified",
      total_cents: 3558,
      payment_method: "pix",
      payment_status: "pending",
      order_items: [
        { product_name: "X-Salada", quantity: 1, note: "Sem cebola" },
        { product_name: "Skol Lata 350 ml", quantity: 1, note: null },
      ],
    },
    companies: { name: "Padaria Conquista", slug: "padaria-conquista" },
  };

  const driver = toDriverDelivery(row);
  assert.equal(driver.orderTotalCents, 3558);
  assert.equal(driver.paymentMethod, "pix");
  assert.equal(driver.paymentStatus, "pending");
  assert.equal(driver.items?.length, 2);
  assert.equal(driver.items?.[0].note, "Sem cebola");

  const pub = toPublicDelivery(row, {
    rating: 5,
    tags: ["Entrega rápida"],
    comment: "Top!",
    createdAt: "2026-12-30T17:05:00.000Z",
  });
  assert.equal(pub.rating?.rating, 5);
  assert.equal("orderTotalCents" in pub, false);
  assert.equal("customerPhone" in pub, false);
  assert.equal("items" in pub, false);
});

test("migration de delivery_ratings ativa RLS e restringe escrita pública", () => {
  const sql = fs.readFileSync("supabase/migrations/202612300003_delivery_ratings.sql", "utf8");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /check \(rating between 1 and 5\)/i);
  assert.match(sql, /delivery_id uuid not null unique/i);
  assert.match(sql, /revoke all on table public\.delivery_ratings from public, anon/i);
});
