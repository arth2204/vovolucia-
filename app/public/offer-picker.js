// Escolha da oferta: Árvore Área Externa (R$ 149,90) ou Árvore menor Área Interna (R$ 99,90)
(function () {
  var OFFERS = {
    ext: { name: 'Árvore para Área Externa', sub: 'Tamanho completo 1,8m • resistente ao tempo', price: 14990, old: 29978, stock: 4 },
    int: { name: 'Árvore menor – Área Interna', sub: 'Tamanho compacto • ideal para dentro de casa', price: 9990, old: 19980, stock: 4 }
  };
  var cur = 'ext';
  var brl = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); };
  window.getOffer = function () { return cur; };

  // mesmo cálculo do checkout (server.mjs): 5% no Pix, sem outro desconto
  function pixPrice(c) { return c - Math.round(c * 5 / 100); }

  // previsão: 5 dias úteis a partir de hoje; some quando já não chega antes do Natal
  function eta() {
    var d = new Date(), left = 5;
    while (left > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) left--; }
    if (d.getMonth() !== 11 || d.getDate() > 23) return '';
    return '🚚 <b>Chega antes do Natal:</b> pagando hoje, previsão até <b>' + d.getDate() + '/12</b>, frete grátis.';
  }

  function apply() {
    var o = OFFERS[cur];
    document.querySelectorAll('.price[data-price]').forEach(function (e) { e.setAttribute('data-price', o.price); e.textContent = brl(o.price); });
    document.querySelectorAll('.compare-at-price').forEach(function (e) { e.textContent = brl(o.old); });
    document.querySelectorAll('.discount__percentage').forEach(function (e) {
      var t = Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); })[0];
      if (t) t.nodeValue = Math.round((1 - o.price / o.old) * 100) + '%';
    });
    document.querySelectorAll('[id^="parcela-"]').forEach(function (e) { e.textContent = brl(Math.round(o.price / 12)); });
    document.querySelectorAll('.stock-txt').forEach(function (e) {
      e.innerHTML = 'Restam apenas <b>' + o.stock + ' unidade' + (o.stock > 1 ? 's' : '') + '</b> em estoque!';
    });
    document.querySelectorAll('.vl-pix').forEach(function (e) {
      e.innerHTML = '<strong>' + brl(pixPrice(o.price)) + ' no Pix</strong><small>5% de desconto pagando no Pix</small>';
    });
    document.querySelectorAll('.vl-sticky-price').forEach(function (e) { e.innerHTML = '<b>' + brl(pixPrice(o.price)) + '</b> no Pix · Frete grátis'; });
    document.querySelectorAll('.offer-picker label').forEach(function (l) { l.classList.toggle('on', l.getAttribute('data-k') === cur); });
  }

  function build() {
    var h = '<div class="offer-picker" role="radiogroup" aria-label="Escolha a oferta"><div class="vl-pix"></div><div class="offer-title">Escolha sua árvore:</div>';
    Object.keys(OFFERS).forEach(function (k) {
      var o = OFFERS[k];
      h += '<label data-k="' + k + '"><input type="radio" name="offer" value="' + k + '"' + (k === cur ? ' checked' : '') + '>' +
        '<span class="o-dot"></span><span class="o-txt"><b>' + o.name + '</b><small>' + o.sub + '</small></span>' +
        '<span class="o-price"><s>' + brl(o.old) + '</s><b>' + brl(o.price) + '</b></span></label>';
    });
    return h + '<div class="stock"><span class="stock-dot"></span><span class="stock-txt"></span></div><div class="vl-eta">' + eta() + '</div></div>';
  }

  function init() {
    document.querySelectorAll('variant-picker').forEach(function (vp) {
      if (vp.previousElementSibling && vp.previousElementSibling.classList.contains('offer-picker')) return;
      var w = document.createElement('div'); w.innerHTML = build();
      vp.parentNode.insertBefore(w.firstChild, vp);
    });
    var sf = document.querySelector('#md-sticky-atc form');
    if (sf && !sf.querySelector('.vl-sticky-price')) {
      sf.style.flexWrap = 'wrap';
      var p = document.createElement('div'); p.className = 'vl-sticky-price';
      sf.insertBefore(p, sf.firstChild);
    }
    var bar = document.getElementById('md-sticky-atc');
    if (bar) {
      var onScroll = function () {
        var seen = Array.prototype.some.call(document.querySelectorAll('.add-to-cart-button'), function (b) {
          var r = b.getBoundingClientRect(); return b.offsetWidth && r.bottom > 0 && r.top < window.innerHeight;
        });
        bar.classList.toggle('vl-on', !seen);
        bar.classList.toggle('vl-off', seen);
      };
      document.addEventListener('scroll', onScroll, { passive: true, capture: true });
      window.addEventListener('load', onScroll);
      onScroll();
    }
    // botão do fim das informações: só rola até o botão principal (não abre checkout)
    document.querySelectorAll('.vl-cta').forEach(function (c) {
      c.addEventListener('click', function () {
        var b = Array.prototype.filter.call(document.querySelectorAll('.add-to-cart-button'), function (x) { return x.offsetWidth; })[0];
        if (b) b.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
    document.addEventListener('change', function (e) {
      if (e.target && e.target.name === 'offer') { cur = e.target.value; apply(); }
    });
    // mantém as duas cópias (desktop/celular) em sincronia
    document.querySelectorAll('input[name="offer"]').forEach(function (r) { r.checked = r.value === cur; });
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
