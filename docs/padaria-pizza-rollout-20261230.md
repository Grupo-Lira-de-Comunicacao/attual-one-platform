# Padaria Conquista — pizza inteira / meio a meio

Escopo: exclusivamente a empresa cujo slug é `padaria-conquista`. Sem novos serviços, custos ou jobs contínuos. Não alterar produtos, pedidos históricos, usuários, outras lojas, descontos, meios de pagamento ou entrega.

- Operação: duas opções na entrada do cardápio e no topo de Novo pedido, tamanho, escolha e confirmação de cada sabor, resumo e observação para a cozinha.
- Preço: média dos preços vigentes em centavos, arredondamento de meio centavo para cima; outros tenants seguem pelo maior preço. A regra fica habilitada por perfil, não por um preço fornecido pelo navegador.
- Promoção: preservado o cálculo existente da promoção semanal da Padaria no checkout, reproduzido no admin. O perfil atual contém os mesmos quatro SKUs, R$29,90, segunda a quinta e datas de exclusão de 2026. Gestão de calendário/promos de outros anos não faz parte desta missão.
- Limite de estoque: pizzas meio a meio com qualquer sabor sujeito a estoque controlado são bloqueadas, porque os RPCs de movimentação atuais não contabilizam duas metades. As 76 pizzas atuais não controlam estoque.
- Pedidos já salvos: edição mantém nome/configuração/preço unitário originais das pizzas configuradas, se a linha original for identificada. Alterar sabores requer remover a linha e montar outra.

## Homologação isolada

`npm test`, `npm run type-check`, `npm run build`. Execute também os três arquivos SQL na ordem a seguir **somente em PostgreSQL descartável, vazio**:
1. `tests/sql/padaria-pizza-fixture.sql`
2. `supabase/migrations/202612300001_padaria_pizza_average.sql`
3. `tests/sql/padaria-pizza-regression.sql`

A fixture não substitui o teste de integração em um Supabase de homologação com RLS real e clientes web (mobile e desktop). Nenhuma gravação de teste na produção. Antes de publicar, validar também abertura/fechamento do modal, navegação, confirmação, carrinho, editar pedido, adicionais de itens normais, cupons e entrega.

## Publicação controlada

1. Confirmar main/produção ainda baseadas no commit `8947013097379431350c0b075f6a62b884160630` e validar o CI e o preview.
2. Obter backup verificável (incluindo perfil e definições originais dos RPCs), aprovação canônica N4 pelo ATLAS v4 e checar `md5(pg_get_functiondef(p.oid))` antes da migração: `create_order=fb990c331439cc4ec6f97a6e2b014d92`, `public_store_checkout=596f09a984404f5b8111c715f11c74f0`, `update_order=553f89d27a018bbc407274fa83bcb928`. Se divergirem, reavaliar; não sobrescrever alterações posteriores.
3. Publicar o frontend compatível antes de ativar a regra no banco: a interface fica desativada enquanto o perfil estiver em `highest`. Aplicar a migração atomicamente pela capacidade N4 autorizada; verificar perfil, grants e definições de funções.
4. Verificar o menu público e a sessão da Padaria sem criar pedido real; confirmar os outros tenants mantêm a regra anterior.
5. Se necessário, desabilitar a nova regra por alteração autorizada do perfil para `highest` e reverter o deploy ao commit anterior. Não apagar pedidos nem substituir configurações históricas; rollback de funções somente por migração N4 usando backup validado.
