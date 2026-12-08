// Rastreamento: guarda UTMs/IDs de campanha e leva até o pedido (Utmify)
(function () {
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'src', 'sck', 'xcod', 'fbclid', 'gclid', 'ttclid', 'campaign_id', 'adset_id', 'ad_id'];
  var K = 'vl_utms';
  function read() { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) {} }
  var q = new URLSearchParams(location.search), cur = read(), fresh = false;
  KEYS.forEach(function (k) { var v = q.get(k); if (v) { if (!fresh) { cur = {}; fresh = true; } cur[k] = v.slice(0, 300); } });
  if (fresh) { cur.landing = location.pathname; cur.ts = Date.now(); save(cur); }
  function cookie(n) { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  window.getTracking = function () {
    var o = read(), out = {};
    KEYS.forEach(function (k) { if (o[k]) out[k] = o[k]; });
    out.fbp = cookie('_fbp'); out.fbc = cookie('_fbc');
    out.referrer = document.referrer ? document.referrer.slice(0, 300) : '';
    return out;
  };
  // repassa os parâmetros para o checkout
  window.trackQuery = function () {
    var o = read(), p = [];
    KEYS.forEach(function (k) { if (o[k]) p.push(k + '=' + encodeURIComponent(o[k])); });
    return p.length ? '&' + p.join('&') : '';
  };
})();
