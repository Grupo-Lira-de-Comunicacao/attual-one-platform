# Onboarding Padronizado de Loja Parceira / Portfólio — ATTUAL ONE

Guia rápido do Grupo Lira de Comunicação para colocar um novo parceiro ou loja de portfólio no ar em `loja.attualone.com.br/<slug>` **sem alterar código**.

## 1. Criar a empresa no Painel Mestre (`/mestre`)
1. Acesse `https://app.attualone.com.br/mestre` com sua conta de administrador da plataforma.
2. Cadastre a nova empresa com um `slug` limpo em letras minúsculas (ex.: `bar-point-centro`, `mirandas-burguer`, `cervejaria-target`).
3. Envie o convite do proprietário (ou vincule sua própria conta do Grupo Lira para lojas de portfólio/demonstração).

## 2. Configurar Identidade Visual & Regras (`/configuracoes`)
Dentro do painel da empresa, abra **Configurações → Empresa e loja** e preencha:
- **URL do logotipo:** pode usar um arquivo já disponível em `/brands/` ou uma URL pública do Supabase Storage:
  - Padaria Conquista: `/brands/padaria-conquista-logo.png` (Cores: `#A33B26` / `#D79A36`, 18+ ativado, Configurador de Pizzas ativado)
  - Bar Point do Centro: `/brands/bar-point-centro-logo.png` (Cores: `#121216` / `#FFD200`, 18+ ativado)
  - Miranda’s Point & Burguer: `/brands/mirandas-burguer-logo.png` (Cores: `#191410` / `#E9A825`, 18+ opcional)
- **Cor principal** e **Cor secundária / destaque**
- **Mensagem de capa** e **Faixa de promoção** (exibida no topo da loja pública)
- **Exigir confirmação 18+** (ativa automaticamente a tela de confirmação de maioridade sincronizada por 30 dias)
- **Zonas de entrega por bairro** (taxas e bairro padrão/fallback)
- Marque **Loja pública habilitada** e **Loja aberta para pedidos**.

## 3. Cadastrar Catálogo, Estoque e Promoções
1. Em **Catálogo**, cadastre categorias e produtos (com foto ou vídeo, preço e marcação `18+` para bebidas alcoólicas).
2. Em **Recompensas**, configure cupons de boas-vindas (ex.: `BEMVINDO10`) e regras de fidelidade.

## 4. Checklist de Homologação antes de divulgar
- [ ] A loja abre em `https://loja.attualone.com.br/<slug>` com logotipo, cores e horários corretos.
- [ ] A loja aparece listada com logotipo e botão colorido em `https://loja.attualone.com.br`.
- [ ] Se tiver bebidas alcoólicas, o gate 18+ aparece na primeira visita e permite concluir checkout sem erro 403.
- [ ] Um pedido de teste (Retirada ou Delivery) entra no painel **Pedidos** e gera o link de rastreamento.
