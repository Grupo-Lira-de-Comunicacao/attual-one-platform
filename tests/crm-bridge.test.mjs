import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCrmEventEnvelope,
  dispatchCrmEvent,
  signCrmWebhookPayload,
  verifyCrmWebhookSignature,
} from "../lib/crm-bridge.ts";

const TEST_SECRET = "attual-test-hmac-secret-2026-min16";

test("crm-bridge: gera envelope canônico mínimo sem PII e com flags seguras", () => {
  const env = buildCrmEventEnvelope({
    eventId: "evt_fixture_001",
    eventType: "delivery.rated",
    occurredAt: "2026-12-31T18:00:00Z",
    tenantSlug: "Padaria-Conquista",
    companyId: "comp-123",
    externalOrderId: "ord-999",
    status: "delivered",
    itemCount: 3,
    fulfillmentType: "delivery",
    ratingStars: 5,
    a1CustomerId: "cust-1",
    explicitLinkId: null,
  });

  assert.equal(env.schema_version, "1.0");
  assert.equal(env.tenant_slug, "padaria-conquista");
  assert.equal(env.business_unit_ref, "attual-one:padaria-conquista");
  assert.equal(env.marketing_allowed, false);
  assert.equal(env.external_action_allowed, false);
  assert.equal(env.order_summary.rating_stars, 5);
  assert.deepEqual(Object.keys(env).sort(), [
    "business_unit_ref",
    "company_id",
    "correlation_id",
    "customer_ref",
    "event_id",
    "event_type",
    "external_action_allowed",
    "external_order_id",
    "marketing_allowed",
    "occurred_at",
    "order_summary",
    "schema_version",
    "status",
    "tenant_slug",
  ]);
});

test("crm-bridge: assina e verifica HMAC-SHA256 e bloqueia adulteração/replay", () => {
  const env = buildCrmEventEnvelope({
    eventType: "order.created",
    tenantSlug: "padaria-conquista",
    companyId: "comp-123",
    externalOrderId: "ord-100",
    status: "pending",
    itemCount: 2,
    fulfillmentType: "pickup",
  });
  const rawBody = JSON.stringify(env);
  const nowSec = 1_798_740_000;
  const { timestamp, signature } = signCrmWebhookPayload(rawBody, nowSec, TEST_SECRET);

  assert.deepEqual(
    verifyCrmWebhookSignature({
      rawBody,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret: TEST_SECRET,
      nowSec: nowSec + 60,
    }),
    { ok: true },
  );

  // Payload adulterado
  assert.deepEqual(
    verifyCrmWebhookSignature({
      rawBody: rawBody.replace("pending", "delivered"),
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret: TEST_SECRET,
      nowSec: nowSec + 10,
    }),
    { ok: false, reason: "SIGNATURE_MISMATCH" },
  );

  // Replay expirado (> 5 minutos)
  assert.deepEqual(
    verifyCrmWebhookSignature({
      rawBody,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret: TEST_SECRET,
      nowSec: nowSec + 301,
    }),
    { ok: false, reason: "EXPIRED_TIMESTAMP" },
  );
});

test("crm-bridge: dispatch fica em modo seguro (no-op) sem credenciais e envia com mock", async () => {
  const env = buildCrmEventEnvelope({
    eventType: "order.status_changed",
    tenantSlug: "padaria-conquista",
    companyId: "comp-123",
    externalOrderId: "ord-101",
    status: "preparing",
    itemCount: 1,
    fulfillmentType: "delivery",
  });

  const skipped = await dispatchCrmEvent(env, { webhookUrl: "", webhookSecret: "" });
  assert.deepEqual(skipped, { status: "skipped_unconfigured" });

  let capturedHeaders = {};
  const sent = await dispatchCrmEvent(env, {
    webhookUrl: "https://crm.example.invalid/api/v1/integrations/attual-one",
    webhookSecret: TEST_SECRET,
    nowSec: 1_798_740_000,
    fetchImpl: async (_url, init) => {
      capturedHeaders = init?.headers ?? {};
      return new Response("ok", { status: 200 });
    },
  });

  assert.deepEqual(sent, { status: "sent", httpStatus: 200 });
  assert.match(capturedHeaders["X-Attual-Signature"], /^sha256=[a-f0-9]{64}$/);
  assert.equal(capturedHeaders["X-Attual-Event-Id"], env.event_id);
});
