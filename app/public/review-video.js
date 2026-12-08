// Abre o vídeo das avaliações num player por cima da página.
(function () {
  var box;
  function close() {
    if (!box) return;
    var v = box.querySelector('video');
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    box.remove(); box = null;
    document.body.style.overflow = '';
  }
  function open(src) {
    close();
    box = document.createElement('div');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Vídeo da avaliação');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:16px';
    var v = document.createElement('video');
    v.src = src; v.controls = true; v.autoplay = true; v.playsInline = true;
    v.style.cssText = 'max-width:100%;max-height:100%;border-radius:12px;background:#000;outline:none';
    var x = document.createElement('button');
    x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Fechar vídeo');
    x.style.cssText = 'position:absolute;top:14px;right:14px;width:40px;height:40px;border:0;border-radius:50%;background:#fff;color:#000;font-size:20px;cursor:pointer;line-height:1';
    x.onclick = close;
    box.onclick = function (e) { if (e.target === box) close(); };
    box.appendChild(v); box.appendChild(x);
    document.body.appendChild(box);
    document.body.style.overflow = 'hidden';
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-video]');
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    open(b.getAttribute('data-video'));
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
})();
