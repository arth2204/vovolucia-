// Comportamento dos botões de compra:
//  - botão PRINCIPAL "Comprar agora" -> abre o checkout
//  - botão fixo (barra de baixo) -> só rola até o botão principal
//  - carrinho, links /cart e /checkout e qualquer outro -> não fazem nada
(function () {
  var ADD = 'form[action*="/cart/add"]';

  function qtyIn(form) {
    var q = form && form.querySelector('input[name="quantity"]');
    var n = q ? parseInt(q.value, 10) : 1;
    return n > 0 ? n : 1;
  }
  function isSticky(form) {
    // só o formulário da barra fixa (id "product-form-sticky-atc") é "fixo"
    return !!form && /sticky/i.test(form.getAttribute('id') || '');
  }
  function visible(el) {
    return !!el && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }
  function mainButton() {
    var forms = Array.prototype.slice.call(document.querySelectorAll(ADD)).filter(function (f) { return !isSticky(f); });
    for (var i = 0; i < forms.length; i++) {
      var b = forms[i].querySelector('button[type="submit"], button[name="add"]');
      if (visible(b)) return b;
    }
    return null;
  }
  function goToMain() {
    var b = mainButton();
    if (!b) return;
    b.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // destaque rápido para o cliente ver onde clicar
    try {
      b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }],
        { duration: 600, delay: 450, iterations: 2 });
    } catch (e) {}
  }
  var fired = false;
  function checkout(form) {
    var go = '/checkout?qty=' + qtyIn(form) + '&v=' + (window.getOffer ? window.getOffer() : 'ext') + (window.trackQuery ? window.trackQuery() : '');
    // InitiateCheckout: UMA vez, só aqui (botão principal "Comprar agora")
    if (!fired) {
      fired = true;
      try {
        var prices = { ext: 14990, int: 9990 }, v = window.getOffer ? window.getOffer() : 'ext', n = qtyIn(form);
        if (window.fbq) fbq('track', 'InitiateCheckout', { value: prices[v] * n / 100, currency: 'BRL', content_type: 'product', content_ids: ['67990875177022-' + v], num_items: n });
      } catch (e) {}
    }
    setTimeout(function () { location.href = go; }, 250);
  }
  function handleAdd(form) { if (isSticky(form)) goToMain(); else checkout(form); }

  // envio de formulário (inclui Enter)
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f && f.matches && f.matches(ADD)) {
      e.preventDefault(); e.stopImmediatePropagation(); handleAdd(f);
    }
  }, true);

  // cliques
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    // botões dentro de um formulário de compra
    var form = t.closest(ADD);
    var btn = t.closest('button, input[type="submit"], [role="button"]');
    if (form && btn && (btn.type === 'submit' || btn.getAttribute('name') === 'add')) {
      e.preventDefault(); e.stopImmediatePropagation(); handleAdd(form); return;
    }

    // carrinho / checkout / qualquer atalho que levaria ao checkout: não faz nada
    var cart = t.closest('a[href="/cart"], a[href="/checkout"], a[href^="/cart"], .btn-checkout, cart-icon, [aria-label*="carrinho" i]');
    if (cart && !form) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
})();

// Links para páginas que não existem nesta cópia (coleções, conta, políticas...) não fazem nada.
(function () {
  var OK = /^\/($|products\/arvore-de-natal-da-vovo-lucia-1-8m)/;
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^(#|mailto:|tel:|javascript:)/i.test(href)) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin) return;          // links externos (WhatsApp, Instagram...) seguem normal
    if (OK.test(u.pathname)) return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
})();
