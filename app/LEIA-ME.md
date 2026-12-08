# Página da Árvore de Natal Vovó Lúcia (com checkout próprio)

## Rodar
    node server.mjs            # abre em http://localhost:3000 (precisa de Node 18+)

Modo teste é o padrão: nenhum pagamento real, Pix fictício e botão "simular pagamento".

## Vender de verdade (Veno Payments)
Crie uma chave em Dashboard > Integracoes > API Keys (beta.venopayments.com). Local: crie app/.env com VENO_API_KEY=veno_live_... (o .env nao vai pro GitHub). Na Vercel: Settings > Environment Variables > VENO_API_KEY.

    node server.mjs

Com isso o Pix gera QR Code real e o cartão é cobrado (o número do cartão vai direto ao
Veno (veno.js, 3DS) pelo navegador, nunca passa pelo seu servidor). Pedidos ficam em orders.json.

## Preço / cupom / desconto Pix
Edite o topo de server.mjs (PRODUCT, COUPON, PIX_PCT).

## Regerar a página a partir do zip
    node ../tools/build.mjs public/index.html   (depois de copiar o index.html original do zip)
