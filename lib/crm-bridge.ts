import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const CRM_EVENT_TYPES = [
  "order.created",
  "order.status_changed",
  "delivery.driver_assigned",
  "delivery.completed",
  "order.cancelled",
  "delivery.issue",
  "delivery.rated",
] as const;

export type CrmEventType = (typeof CRM_EVENT_TYPES)[number];

export interface CrmEventEnvelope {
  schema_version: "1.0";
  event_id: string;
  event_type: CrmEventType;
  occurred_at: string;
  correlation_id: string;
  tenant_slug: string;
  company_id: string;
  business_unit_ref: string;
  external_order_id: string;
  status: string;
  order_summary: {
    item_count: number;
    fulfillment_type: "delivery" | "pickup" | "dine_in";
    rating_stars: number | null;
  };
  customer_ref: {
    a1_customer_id: string | null;
    explicit_link_id: string | null;
  };
  marketing_allowed: false;
  external_action_allowed: false;
}

export interface BuildCrmEventInput {
  eventId?: string;
  eventType: CrmEventType;
  occurredAt?: string;
  correlationId?: string;
  tenantSlug: string;
  companyId: string;
  externalOrderId: string;
  status: string;
  itemCount: number;
  fulfillmentType: "delivery" | "pickup" | "dine_in";
  ratingStars?: number | null;
  a1CustomerId?: string | null;
  explicitLinkId?: string | null;
}

const MAX_SIGNATURE_AGE_SECONDS = 300; // 5 minutos contra replay

/**
 * Monta o envelope canônico mínimo conforme docs/architecture/ATTUAL_ONE_CRM_CONTRACT_V1.md.
 * Nunca inclui endereço completo, dados de pagamento, WhatsApp pessoal de motoboy ou PII livre.
 */
export function buildCrmEventEnvelope(input: BuildCrmEventInput): CrmEventEnvelope {
  if (!CRM_EVENT_TYPES.includes(input.eventType)) {
    throw new Error(`Evento CRM inválido: ${String(input.eventType)}`);
  }
  const slug = input.tenantSlug.trim().toLowerCase();
  if (!slug || !input.companyId.trim() || !input.externalOrderId.trim()) {
    throw new Error("tenantSlug, companyId e externalOrderId são obrigatórios.");
  }
  const itemCount = Number.isFinite(input.itemCount) && input.itemCount >= 0 ? Math.trunc(input.itemCount) : 0;
  const ratingStars =
    typeof input.ratingStars === "number" && input.ratingStars >= 1 && input.ratingStars <= 5
      ? Math.trunc(input.ratingStars)
      : null;

  return {
    schema_version: "1.0",
    event_id: input.eventId?.trim() || `evt_${randomUUID()}`,
    event_type: input.eventType,
    occurred_at: input.occurredAt || new Date().toISOString(),
    correlation_id: input.correlationId?.trim() || input.externalOrderId,
    tenant_slug: slug,
    company_id: input.companyId.trim(),
    business_unit_ref: `attual-one:${slug}`,
    external_order_id: input.externalOrderId.trim(),
    status: input.status.trim(),
    order_summary: {
      item_count: itemCount,
      fulfillment_type: input.fulfillmentType,
      rating_stars: ratingStars,
    },
    customer_ref: {
      a1_customer_id: input.a1CustomerId?.trim() || null,
      explicit_link_id: input.explicitLinkId?.trim() || null,
    },
    marketing_allowed: false,
    external_action_allowed: false,
  };
}

export function signCrmWebhookPayload(
  rawBody: string,
  timestampSec: number,
  secret: string,
): { timestamp: string; signature: string } {
  if (!secret || secret.length < 16) {
    throw new Error("Segredo HMAC ausente ou muito curto (mínimo 16 caracteres).");
  }
  const timestamp = String(Math.trunc(timestampSec));
  const digest = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return { timestamp, signature: `sha256=${digest}` };
}

export function verifyCrmWebhookSignature(params: {
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  secret: string;
  nowSec?: number;
  maxAgeSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { rawBody, timestampHeader, signatureHeader, secret } = params;
  if (!timestampHeader || !signatureHeader || !secret) {
    return { ok: false, reason: "MISSING_SIGNATURE_OR_SECRET" };
  }
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, reason: "INVALID_TIMESTAMP" };
  }
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const maxAge = params.maxAgeSeconds ?? MAX_SIGNATURE_AGE_SECONDS;
  if (Math.abs(nowSec - ts) > maxAge) {
    return { ok: false, reason: "EXPIRED_TIMESTAMP" };
  }
  if (!signatureHeader.startsWith("sha256=")) {
    return { ok: false, reason: "INVALID_SIGNATURE_FORMAT" };
  }

  const expected = signCrmWebhookPayload(rawBody, ts, secret).signature;
  const a = Buffer.from(signatureHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "SIGNATURE_MISMATCH" };
  }
  return { ok: true };
}

export type DispatchCrmResult =
  | { status: "skipped_unconfigured" }
  | { status: "sent"; httpStatus: number }
  | { status: "failed"; httpStatus?: number; error: string };

/**
 * Envia o evento assinado apenas quando URL e segredo estiverem explicitamente configurados.
 * Sem credenciais no ambiente, opera em modo seguro (no-op) sem quebrar o fluxo de pedidos.
 */
export async function dispatchCrmEvent(
  envelope: CrmEventEnvelope,
  options?: {
    webhookUrl?: string;
    webhookSecret?: string;
    fetchImpl?: typeof fetch;
    nowSec?: number;
  },
): Promise<DispatchCrmResult> {
  const webhookUrl = options?.webhookUrl ?? process.env.ATTUAL_CRM_WEBHOOK_URL ?? "";
  const webhookSecret = options?.webhookSecret ?? process.env.ATTUAL_CRM_WEBHOOK_SECRET ?? "";
  if (!webhookUrl || !webhookSecret) {
    return { status: "skipped_unconfigured" };
  }

  const rawBody = JSON.stringify(envelope);
  const nowSec = options?.nowSec ?? Math.floor(Date.now() / 1000);
  const { timestamp, signature } = signCrmWebhookPayload(rawBody, nowSec, webhookSecret);
  const fetchImpl = options?.fetchImpl ?? fetch;

  try {
    const res = await fetchImpl(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Attual-Timestamp": timestamp,
        "X-Attual-Signature": signature,
        "X-Attual-Event-Id": envelope.event_id,
      },
      body: rawBody,
    });
    if (!res.ok) {
      return { status: "failed", httpStatus: res.status, error: `CRM webhook HTTP ${res.status}` };
    }
    return { status: "sent", httpStatus: res.status };
  } catch (err) {
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Erro de rede ao enviar evento CRM",
    };
  }
}
