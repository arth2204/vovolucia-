# Página da Árvore de Natal Vovó Lúcia (com checkout próprio)

## Rodar
    node server.mjs            # abre em http://localhost:3000 (precisa de Node 18+)

Modo teste é o padrão: nenhum pagamento real, Pix fictício e botão "simular pagamento".

## Vender de verdade (Mercado Pago)
Crie uma conta em mercadopago.com.br/developers, pegue as credenciais e rode:

    $env:MP_ACCESS_TOKEN="APP_USR-..."; $env:MP_PUBLIC_KEY="APP_USR-..."; node server.mjs

Com isso o Pix gera QR Code real e o cartão é cobrado (o número do cartão vai direto ao
Mercado Pago pelo navegador, nunca passa pelo seu servidor). Pedidos ficam em orders.json.

## Preço / cupom / desconto Pix
Edite o topo de server.mjs (PRODUCT, COUPON, PIX_PCT).

## Regerar a página a partir do zip
    node ../tools/build.mjs public/index.html   (depois de copiar o index.html original do zip)
