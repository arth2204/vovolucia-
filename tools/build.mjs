import fs from 'node:fs';
const f = process.argv[2];
let h = fs.readFileSync(f, 'utf8');
const BLOCK_SRC = /yampi|dooki|fbevents|connect\.facebook|mythad|adaether|funmora|ks-la\.net|ap4r\.com|googletagmanager|monorail|shopifysvc|perf-kit|merchantwidget|origin_trials|shop_events_listener|webmcp|trekkie|b517eed15w99|loader\.init-shop-cart-sync|loader\.shop-login-button|js\/events(_1)?\.js|js\/security\.js|js\/bk-main|js\/bk-starSection/i;
const BLOCK_INLINE = /yampi|dooki|fbq\(|mythad|adaether|funmora|monorail|trekkie|gtag\(|ShopifyAnalytics|wpmLoader|kwaiq|kwai|merchantWidgetScript/i;
const before = h.length;
h = h.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, a, b) => {
  const src = (a.match(/src=["']([^"']+)["']/i) || [])[1] || '';
  return src ? (BLOCK_SRC.test(src) ? '' : m) : (BLOCK_INLINE.test(b) ? '' : m);
});
h = h.replace(/<link[^>]+(?:yampi|dooki|mythad|googletagmanager|shopifysvc)[^>]*>/gi, '');
h = h.replace(/<div class="yampi-loader">[\s\S]*?<\/div>\s*<\/div>/i, '');
h = h.replace(/<head([^>]*)>/i, '<head$1><base href="/">');
h = h.replace('</head>', '<script src="/checkout-redirect.js"></script><script src="/review-video.js"></script><link rel="stylesheet" href="/footer.css"></head>');
// o zip perdeu o shadow DOM do menu: recolocar (copiado do site no ar)
const OVERFLOW_SHADOW = '<template shadowrootmode="open"><link href="css/overflow-list.css" rel="stylesheet" type="text/css" media="all">' +
  '<ul part="list"><slot></slot><slot name="more" part="more"><li part="more"><button class="button" type="button" tabindex="0">Mais</button></li></slot><li part="placeholder"></li></ul>' +
  '<div part="overflow"><ul part="overflow-list"><slot name="overflow"></slot></ul></div></template>';
h = h.replace(/(<overflow-list\b[^>]*>)/gi, '$1' + OVERFLOW_SHADOW);
// variáveis de tema do app de avaliações (eram injetadas por JS; valores copiados do site no ar)
const BK_VARS = '--bk-accent:#000000;--bk-accent-raw:0,0,0;--bk-accent-opacity:1;--bk-background-color:transparent;--bk-primary:#ffffff;--bk-primary-raw:255,255,255,1;--bk-primary-hs:0,0%;--bk-primary-l:100%;--bk-primaryText:#374151;--bk-primaryText-raw:55,65,81;--bk-primaryText-opacity:1;--bk-primary-text:#374151;--bk-secondary:#fcbc04;--bk-secondary-raw:252,188,4,1;--bk-secondary-hs:45,98%;--bk-secondary-l:50%;--bk-secondaryText:#ffffff;--bk-secondaryText-raw:255,255,255;--bk-secondaryText-opacity:1;--bk-tertiary:#ffffff;--bk-tertiary-raw:255,255,255,1;--bk-tertiary-hs:0,0%;--bk-tertiary-l:100%;--bk-border-radius:16px;--bk-star-size:16px;--bk-text-size:16px;--bk-qaIcon:#374151;--bk-qaIcon-raw:55,65,81;--bk-qaIcon-opacity:1;';
h = h.replace('</head>', '<style>.bk-reviews > *{' + BK_VARS + '}body{' + BK_VARS + '}</style></head>');
// rodapé: seções abrem/fecham no celular (começam fechadas)
{
  const i = h.indexOf('<footer');
  if (i > 0) {
    let foot = h.slice(i);
    foot = foot.replace(/data-disable-on-mobile="true" open-by-default-on-mobile=""/g, 'data-disable-on-mobile="false"');
    foot = foot.replace(/(<details class="[^"]*menu__details[^>]*?)sopen=""/g, '$1');
    h = h.slice(0, i) + foot;
  }
}
// provas sociais (avaliações copiadas do site no ar)
import_reviews: {
  const dir = new URL('../app/', import.meta.url);
  const sec = fs.readFileSync(new URL('reviews-section.html', dir), 'utf8');
  const stars = fs.readFileSync(new URL('reviews-stars.html', dir), 'utf8');
  const mark = '<div id="shopify-section-template--28385922318398__product-recommendations"';
  if (h.includes(mark)) h = h.replace(mark, sec + mark); else console.log('AVISO: ponto das avaliações não encontrado');
  // remove "Você também pode gostar" (carregava vazio, dependia da Shopify)
  h = h.replace(/<div id="shopify-section-template--28385922318398__product-recommendations"[\s\S]*?<\/product-recommendations>\s*<\/div>/, '');
  let n = 0;
  h = h.replace(/<div id="bk-star-section" class="bk-reviews"><\/div>/g, (m) => (n++ === 0 ? stars : m));
}
// botão de compra: "Comprar agora"
h = h.split("Adicionar ao carrinho").join("Comprar agora");
// preço: R$ 149,90 (de R$ 348,60 = 57% off; 12x de R$ 12,49)
for (const [a, c] of [['29790','14990'],['297,90','149,90'],['297.90','149.90'],['"amount":297.9,','"amount":149.9,'],['\\"amount\\":297.9,','\\"amount\\":149.9,'],
  ['</svg>1%','</svg>57%'],['299,78','348,60'],['299.78','348.60'],['29978','34860'],['R$ 24,83','R$ 12,49']]) h = h.split(a).join(c);
// entrega: 5 dias úteis
h = h.split('Código de rastreio em até 2 dias úteis').join('Entrega em até 5 dias úteis');
h = h.split('Você recebe o código de rastreio em até 2 dias úteis após a confirmação do pagamento. ').join('');
h = h.split('leva de 3 a 7 dias úteis a partir da postagem').join('chega em até 5 dias úteis');
// pixel antigo da loja (noscript) sai; entra o novo
h = h.replace(/<noscript><img[^>]*facebook\.com\/tr[^>]*\/><\/noscript>/g, '').replace(/<!-- Meta Pixel Code -->[\s\S]*?<!-- End Meta Pixel Code -->/g, '');
// tela fixa: sem zoom e sem rolagem lateral
h = h.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">').replace('</head>', '<link rel="stylesheet" href="/lock-view.css"><script src="/lock-view.js"></script><script src="/offer-picker.js" defer></script><script src="/meta-pixel.js"></script><script src="/clarity.js"></script><noscript><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=2173751473282777&ev=PageView&noscript=1"/></noscript><script src="https://cdn.utmify.com.br/scripts/utms/latest.js" data-utmify-prevent-xcod-sck data-utmify-prevent-subids async defer></script><script src="/track.js"></script></head>');
// conversão: headline no topo, informações/especificações antes das imagens, sorteio por último
{
  const dir = new URL('../app/', import.meta.url);
  const hero = fs.readFileSync(new URL('vl-headline.html', dir), 'utf8');
  const info = fs.readFileSync(new URL('vl-sections.html', dir), 'utf8');
  const title = '<h3>Árvore de Natal da Vovó Lúcia 1,8m – Espiral com LED, Decoração Completa e Iluminação</h3>';
  if (!h.includes(title)) console.log('AVISO: título não encontrado');
  h = h.split(title).join(hero);
  const raffle = '<p><img src="images/Sorteio_de_Natal_da_Vovo_Lucia_1.png" alt="Sorteio de Natal da Vovó Lúcia"></p>';
  h = h.replace(/(<div class="rte product-description__content">)([\s\S]*?)(<\/div>)/g, (m, open, body, close) => {
    if (!body.includes(raffle)) return m;
    return open + info + body.replace(raffle, '') + raffle + close;
  });
  h = h.replace('</head>', '<link rel="stylesheet" href="/conversion.css"></head>');
}
fs.writeFileSync(f, h);
console.log('antes', before, 'depois', h.length);
