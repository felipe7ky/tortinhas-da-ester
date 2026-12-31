# 🥧 Tortinhas da Ester — Controle de Vendas & Finanças

Sistema web **PWA** (instalável no celular e computador) para controle profissional de vendas semanais, formas de pagamento, fiado ("Quem Deve"), estoque por lote semanal, gastos com insumos e lucro líquido — integrado diretamente ao **Google Sheets** e **Google Drive**.

> **Privacidade:** Este repositório contém apenas o código da interface. **Nenhum dado pessoal, cliente ou valor de venda fica armazenado no GitHub** — tudo vive exclusivamente na Planilha Google privada da conta autenticada.

## Recursos

- **PDV Rápido no Celular (`Vender`):** Registre uma venda em segundos com autocomplete de clientes, alerta automático se o cliente possui fiado em aberto, controle de estoque restante do lote da semana e pagamento em `PIX`, `Dinheiro`, `Cartão`, `Fiado/Pendente` ou `Parcial`.
- **Painel Financeiro (`Painel`):** Faturamento bruto, recebido em caixa, a receber, gastos com insumos, lucro líquido, margem %, meta semanal/mensal, gráfico de evolução mensal, ranking de produtos e melhores clientes.
- **Gestão de Fiado (`Quem Deve`):** Saldo consolidado por cliente, baixa total ou parcial (FIFO automático nos pedidos mais antigos), histórico de quitações e **botão de cobrança educada no WhatsApp** já com resumo dos pedidos e chave PIX.
- **Lotes Semanais & Gastos (`Lotes & Gastos`):** Controle de quantas unidades levou na semana x quanto vendeu x quanto sobrou, além do registro de compras de ingredientes, embalagens, gás e transporte.
- **Sincronização Multi-usuário com Google Sheets:** Cria abas próprias (`SYS_Vendas`, `SYS_Gastos`, `SYS_Lotes`, `SYS_Clientes`, `SYS_Produtos`, `SYS_Pagamentos`, `SYS_Config`, `SYS_Resumo`) sem nunca alterar as abas históricas originais (`VENDAS JUNHO` a `VENDAS DEZEMBRO`), com importador embutido (somente leitura da base antiga) e backup JSON opcional no Google Drive.

## Como liberar acesso no Google Cloud (uma única vez)

No projeto do Google Cloud Console vinculado ao Client ID configurado:

1. Ative a **Google Sheets API** (*APIs e Serviços → Biblioteca → Google Sheets API → Ativar*).
2. Em *Google Auth Platform → Público-alvo (Audience) → Usuários de teste*, adicione o e-mail Google da vendedora/editora.
3. Compartilhe a Planilha Google nativa como **Editor** com a mesma conta.
