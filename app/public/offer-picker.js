// Escolha da oferta: Árvore Área Externa (R$ 149,90) ou Árvore menor Área Interna (R$ 99,90)
(function () {
  var OFFERS = {
    ext: { name: 'Árvore para Área Externa', sub: 'Tamanho completo 1,8m • resistente ao tempo', price: 14990, old: 29978, stock: 4 },
    int: { name: 'Árvore menor – Área Interna', sub: 'Tamanho compacto • ideal para dentro de casa', price: 9990, old: 19980, stock: 4 }
  };
  var cur = 'ext';
  var brl = function (c) { return 'R$ ' + (c / 100).toFixed(2).replace('.', ','); };
  window.getOffer = function () { return cur; };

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
    document.querySelectorAll('.offer-picker label').forEach(function (l) { l.classList.toggle('on', l.getAttribute('data-k') === cur); });
  }

  function build() {
    var h = '<div class="offer-picker" role="radiogroup" aria-label="Escolha a oferta"><div class="offer-title">Escolha sua árvore:</div>';
    Object.keys(OFFERS).forEach(function (k) {
      var o = OFFERS[k];
      h += '<label data-k="' + k + '"><input type="radio" name="offer" value="' + k + '"' + (k === cur ? ' checked' : '') + '>' +
        '<span class="o-dot"></span><span class="o-txt"><b>' + o.name + '</b><small>' + o.sub + '</small></span>' +
        '<span class="o-price"><s>' + brl(o.old) + '</s><b>' + brl(o.price) + '</b></span></label>';
    });
    return h + '<div class="stock"><span class="stock-dot"></span><span class="stock-txt"></span></div></div>';
  }

  function init() {
    document.querySelectorAll('variant-picker').forEach(function (vp) {
      if (vp.previousElementSibling && vp.previousElementSibling.classList.contains('offer-picker')) return;
      var w = document.createElement('div'); w.innerHTML = build();
      vp.parentNode.insertBefore(w.firstChild, vp);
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
