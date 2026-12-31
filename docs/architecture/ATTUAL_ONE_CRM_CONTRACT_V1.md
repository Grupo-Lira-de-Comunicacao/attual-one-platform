# ATTUAL ONE ↔ ATTUAL CRM — Contrato de Integração V1 (Piloto Padaria Conquista)

**Status:** especificação de arquitetura (não ativado em produção)  
**Data:** 31 de dezembro de 2026  
**Escopo inicial:** piloto controlado com `padaria-conquista`  
**Alinhamento:** segue os invariantes de [`MATRIX_INTEGRATION_BOUNDARY_V1.md`](https://github.com/Grupo-Lira-de-Comunicacao/attual-crm/blob/main/docs/architecture/MATRIX_INTEGRATION_BOUNDARY_V1.md)

---

## 1. Fonte de verdade e fronteiras

| Sistema | Fonte de verdade para | NÃO deve fazer |
|---|---|---|
| **ATTUAL ONE** (`yfgnmtlklqxdfyaepwmd`) | Catálogo, produtos, preços, promoções, pedidos, pagamento, entregas, motoboys, avaliações e rastreamento | Duplicar pipeline comercial, funis institucionais ou atendimento omnichannel |
| **ATTUAL CRM** (`hcheyicbontucxotswgh`) | Atendimento, contatos, leads, oportunidades, funis, tarefas, follow-ups, Agenda e ownership comercial | Copiar a base inteira de pedidos/estoque ou comandar despacho de motoboys |

> **Regra de ouro:** integração **unidirecional orientada a eventos mínimos** (ATTUAL ONE → ATTUAL CRM) com idempotência obrigatória. Nenhuma ação externa automática (envio de WhatsApp, campanha ou alteração de pedido) é disparada apenas pelo recebimento de um evento.

---

## 2. Eventos permitidos (V1)

| `event_type` | Quando ocorre no A1 | Uso permitido no CRM |
|---|---|---|
| `order.created` | Novo pedido registrado | Identificar relacionamento e vincular `external_order_id` |
| `order.status_changed` | Mudança de preparo/pronto/saiu para entrega | Exibir situação operacional para o atendente |
| `delivery.driver_assigned` | Motoboy designado (ou trocado) | Atualizar referência de logística (apenas nome/status, sem WhatsApp pessoal) |
| `delivery.completed` | Entrega confirmada | Encerrar acompanhamento e liberar pós-venda autorizado |
| `order.cancelled` / `delivery.issue` | Cancelamento ou ocorrência | Criar alerta/caso para responsável humano |
| `delivery.rated` | Cliente avaliou (1–5 estrelas) | Alimentar indicador de satisfação/pós-venda |

---

## 3. Envelope canônico do evento

```json
{
  "schema_version": "1.0",
  "event_id": "evt_01J...",
  "event_type": "order.status_changed",
  "occurred_at": "2026-12-31T15:00:00Z",
  "correlation_id": "ord_01J...",
  "tenant_slug": "padaria-conquista",
  "company_id": "uuid-da-empresa-no-a1",
  "business_unit_ref": "attual-one:padaria-conquista",
  "external_order_id": "uuid-do-pedido-no-a1",
  "status": "out_for_delivery",
  "order_summary": {
    "item_count": 3,
    "fulfillment_type": "delivery",
    "rating_stars": null
  },
  "customer_ref": {
    "a1_customer_id": "uuid-ou-null",
    "explicit_link_id": "uuid-ou-null"
  },
  "marketing_allowed": false,
  "external_action_allowed": false
}
```

### Campos proibidos no payload V1 (minimização LGPD)
- Senhas, tokens, hashes de pagamento ou dados de cartão;
- Endereço completo, complemento ou coordenadas em tempo real;
- WhatsApp pessoal do motoboy, placa/modelo quando não indispensável;
- Lista detalhada de itens sensíveis ou observações livres com PII desnecessária;
- Qualquer campo não previsto no schema estrito (`reject unknown fields`).

---

## 4. Segurança, identidade e idempotência

1. **Autenticação server-to-server:** assinatura `HMAC-SHA256` (`X-Attual-Signature` + `X-Attual-Timestamp`) com janela de tolerância de 5 minutos. Segredo armazenado exclusivamente no **Infisical** (nunca no Git).
2. **Idempotência obrigatória:** chave única `(source_system, event_id)` no receptor do CRM; reentregas retornam `200 OK` sem duplicar efeitos.
3. **Sem stitching oculto:** associação entre cliente do A1 e contato do CRM ocorre apenas por vínculo explícito e auditável (`explicit_link_id`). Telefone, e-mail ou nome semelhante não fundem registros silenciosamente.
4. **Isolamento multiunidade:** `business_unit_ref` precisa corresponder a uma unidade cadastrada; eventos sem unidade válida ficam em quarentena.
5. **Padrão seguro:** `marketing_allowed = false` e `external_action_allowed = false`.

---

## 5. Auditoria mínima no receptor

Registrar para cada evento recebido:
- `event_id`, `event_type`, `correlation_id`, `received_at`;
- Resultado da validação de assinatura e schema;
- Unidade resolvida (ou motivo da quarentena/rejeição);
- Referência `external_order_id`;
- Ação humana ou sistêmica posterior.

---

## 6. Plano de homologação por fases

1. **Fase 0 (Atual):** apenas documentação de contrato — zero código de rede ou escrita em produção.
2. **Fase 1 (Fixture sintética):** validador de schema + endpoint stub em ambiente isolado com eventos falsos de `padaria-conquista`.
3. **Fase 2 (Consulta read-only):** snapshot agregado (sem PII) sob demanda para o CRM, no mesmo molde da capability `matrix.crm.snapshot`.
4. **Fase 3 (Piloto controlado):** webhook assinado apenas para `padaria-conquista`, com Gate N4 no ATLAS V4 e monitoramento de erros.
5. **Fase 4 (Pós-venda e IA):** somente após homologar a Agenda local, WhatsApp piloto e consentimento explícito.
