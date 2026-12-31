# Playbook — Subdomínio + Landing Page (Padrão Grupo Lira)

Objetivo: padronizar a entrega de **subdomínio + Landing Page** para novos clientes usando a infraestrutura já existente, sem retrabalho e sem misturar sistemas.

---

## Caminho A — Cliente ATTUAL ONE *(Recomendado)*

Ideal para clientes com **loja, cardápio em vídeo, delivery ou rastreio** (ex.: **Padaria Conquista**).

1. **Página pronta no `attual-one-platform`:**
   - Landing Page: `https://loja.attualone.com.br/<slug>/site`
   - Cardápio em Vídeo (QR/NFC): `https://loja.attualone.com.br/<slug>/menu?mesa=01`
   - Loja / Pedido online: `https://loja.attualone.com.br/<slug>`
2. **Apontamento DNS no TurboCloud (WHM → `DNS Zone Manager` → `grupolira.com`):**
   - Criar `1` registro **`CNAME`**:
     - **Nome:** `padariaconquista` *(trocar pelo slug do cliente)*
     - **Destino:** `cname.vercel-dns.com`
   *(Pode ser executado via ATLAS V4 no conector cPanel ou manualmente em 1 minuto.)*
3. **Ativar domínio na Vercel (`attual-one-platform` → Settings → Domains):**
   - Adicionar `padariaconquista.grupolira.com` (SSL gerado automaticamente).

**Vantagem:** zero WordPress, zero plugin vulnerável, preços e vídeos sempre sincronizados com o ATTUAL ONE.

---

## Caminho B — Site institucional WordPress + Elementor *(Hostinger)*

Ideal para clientes que precisam apenas de site institucional fora do ATTUAL ONE.

1. **Hostinger Sites (`studioslira@gmail.com`)** → *Sites → + Adicionar site → WordPress* → informar o subdomínio.
2. **TurboCloud (WHM → `DNS Zone Manager` → `grupolira.com`)** → criar `1` registro **`A`** apontando para o IP informado no hPanel da Hostinger.
3. **WordPress/Elementor** → importar o template base da agência, ajustar identidade visual, WhatsApp e publicar.
4. **Higiene de segurança:** manter plugins mínimos, atualizar core/tema e validar SSL.

---

## Onde cada projeto deve ficar

| Tipo | Ambiente |
|---|---|
| Loja, Cardápio em Vídeo, Delivery e LP integrada | **ATTUAL ONE (Vercel + Supabase)** |
| Site institucional WordPress | **Hostinger Sites (`studioslira@gmail.com`)** |
| Domínio principal `grupolira.com` e DNS | **TurboCloud (WHM/cPanel)** |
| CRM, APIs, Docker e automações | **Hostinger VPS (`splira@gmail.com`)** |
