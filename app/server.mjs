// Servidor da página + checkout próprio. Sem dependências: node server.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { signCtx, readCtx, clientInfo, metaPurchase, utmifyOrder, trackerOrder } from './tracking.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
try { // .env local (não vai pro GitHub); na Vercel use Environment Variables
  for (const l of fs.readFileSync(path.join(DIR, '.env'), 'utf8').split(String.fromCharCode(10))) {
    const i = l.indexOf('='); const k = l.slice(0, i).trim();
    if (i > 0 && k && !(k in process.env)) process.env[k] = l.slice(i + 1).trim();
  }
} catch {}
const PUBLIC = path.join(DIR, 'public');
const ORDERS = process.env.VERCEL ? '/tmp/orders.json' : path.join(DIR, 'orders.json'); // Vercel: disco só em /tmp (temporário)
const PORT = Number(process.env.PORT || 3000);
const VENO_KEY = (process.env.VENO_API_KEY || process.env.veno_api_key || '').trim();   // Veno Payments (opcional; sem chave = modo teste)
const LIVE = !!VENO_KEY;
const VENO = 'https://beta.venopayments.com';

// ---- produto único ----
const PRODUCT = {
  id: '67990875177022',
  title: 'Árvore de Natal da Vovó Lúcia 1,8m – Espiral com LED, Decoração Completa e Iluminação',
  variant: '1 Árvore Espiral + Enfeites Brinde',
  price: 14990, // centavos
  image: '/images/arvore-de-natal-da-vovo-lucia-18m-espiral-com-led-decoracao-completa-e-iluminacao-vovo-lucia-4565233_4.png',
};
const OFFERS = {
  ext: { variant: 'Árvore para Área Externa', price: 14990 },
  int: { variant: 'Árvore menor – Área Interna', price: 9990 },
};
const offer = (v) => OFFERS[v] ? v : 'ext';
const COUPON = { code: 'VOVO20', pct: 20 };
const PIX_PCT = 5;
const MAX_QTY = 10;

function pricing(qty, method, v) {
  const subtotal = OFFERS[offer(v)].price * qty;
  const coupon = Math.round(subtotal * COUPON.pct / 100);
  let total = subtotal - coupon;
  const pix = method === 'pix' ? Math.round(total * PIX_PCT / 100) : 0;
  total -= pix;
  return { subtotal, coupon, pix, shipping: 0, total };
}

// ---- util ----
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4' };

const loadOrders = () => { try { return JSON.parse(fs.readFileSync(ORDERS, 'utf8')); } catch { return {}; } };
const saveOrders = (o) => fs.writeFileSync(ORDERS, JSON.stringify(o, null, 2));

function send(res, code, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(code, { 'content-type': isObj ? 'application/json' : 'text/plain; charset=utf-8',
    'x-content-type-options': 'nosniff', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readJson(req, limit = 50_000) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch (e) { reject(e); } });
  });
}
const digits = (s) => String(s || '').replace(/\D/g, '');
const str = (s, max = 120) => String(s || '').trim().slice(0, max);

function validCpf(c) {
  c = digits(c);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const t of [9, 10]) {
    let s = 0; for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}

function validate(b) {
  const e = {};
  const cust = b.customer || {}, addr = b.address || {};
  if (str(cust.name).split(/\s+/).length < 2) e.name = 'Informe nome e sobrenome';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(str(cust.email))) e.email = 'E-mail inválido';
  if (!validCpf(cust.cpf)) e.cpf = 'CPF inválido';
  if (![10, 11].includes(digits(cust.phone).length)) e.phone = 'Telefone inválido';
  if (digits(addr.cep).length !== 8) e.cep = 'CEP inválido';
  for (const k of ['street', 'number', 'district', 'city']) if (!str(addr[k])) e[k] = 'Obrigatório';
  if (!/^[A-Za-z]{2}$/.test(str(addr.state))) e.state = 'UF inválida';
  return e;
}

// ---- Veno Payments ----
async function veno(method, url, body) {
  const r = await fetch(VENO + url, { method, headers: { authorization: 'Bearer ' + VENO_KEY, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || j.message || 'Erro no gateway'), { status: r.status, detail: j });
  return j;
}
let pubKey = '';
async function publishableKey() { if (!pubKey && LIVE) pubKey = (await veno('GET', '/api/v1/publishable-key')).publishable_key || ''; return pubKey; }
const PAID = new Set(['paid', 'captured']), FAILED = new Set(['denied', 'cancelled', 'expired']);
const UUID = /^[0-9a-f-]{36}$/i;

const TRACK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'sck'];

async function createOrder(b, req) {
  const qty = Math.min(MAX_QTY, Math.max(1, parseInt(b.qty, 10) || 1));
  const method = 'pix'; // só Pix (cartão desativado)
  const errs = validate(b);
  if (Object.keys(errs).length) return { code: 422, body: { errors: errs } };
  const v = offer(b.v);
  const p = pricing(qty, method, v);
  let id = 'VL' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
  const c = { name: str(b.customer.name), email: str(b.customer.email), cpf: digits(b.customer.cpf), phone: digits(b.customer.phone) };
  const a = Object.fromEntries(['cep', 'street', 'number', 'complement', 'district', 'city', 'state'].map((k) => [k, str(b.address[k], 100)]));
  const order = { id, createdAt: new Date().toISOString(), status: 'pending', method, qty, pricing: p, live: LIVE,
    customer: c, address: a, product: { id: PRODUCT.id, title: PRODUCT.title, offer: v, variant: OFFERS[v].variant } };
  const customer = { name: c.name, email: c.email, document: c.cpf, phone: c.phone, address: (a.street + ', ' + a.number).slice(0, 100),
    city: a.city, state: a.state.toUpperCase(), zip_code: digits(a.cep) };
  const products = [{ external_ref: PRODUCT.id + '-' + v, name: ((v === 'int' ? 'Árvore menor Área Interna' : 'Árvore Natal Vovó Lúcia Área Externa') + (qty > 1 ? ' x' + qty : '')), price: p.total, quantity: 1 }];
  const U = b.utm && typeof b.utm === 'object' ? b.utm : {};
  const track = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'sck']) if (U[k]) track[k] = str(U[k], 300);
  order.tracking = Object.fromEntries(Object.entries(U).slice(0, 30).map(([k, v]) => [str(k, 40), str(v, 300)]));
  let out = {};
  if (LIVE) {
    try {
      if (method === 'pix') {
        // contexto do cliente (assinado) volta no webhook de pagamento -> Purchase no Meta e pedido pago na Utmify
        const ci = clientInfo(req);
        const ctx = { ts: Date.now(), q: qty, v, ip: ci.ip, ua: ci.ua, fbp: str(U.fbp, 120), fbc: str(U.fbc, 200), fbclid: str(U.fbclid, 200),
          url: ci.origin ? ci.origin + '/' : undefined, ...track,
          nm: c.name, em: c.email, ph: c.phone, cp: c.cpf,
          ad: a.street + ', ' + a.number + (a.complement ? ' ' + a.complement : '') + ' - ' + a.district + ' - ' + a.city + '/' + a.state.toUpperCase() + ' - CEP ' + digits(a.cep) };
        const cb = /^https:\/\/[^/]*localhost/.test(ci.origin) || !ci.origin.startsWith('https://') ? {} : { callback_url: ci.origin + '/api/webhook/veno?c=' + signCtx(ctx, VENO_KEY) };
        const r = await veno('POST', '/api/v1/pix', { amount: p.total, description: 'Pedido ' + id, external_id: id, payer: customer, products, ...cb, ...track });
        id = order.id = r.id; order.gatewayId = r.id;
        // Utmify: venda pendente (Pix gerado)
        await utmifyOrder({ id: r.id, status: 'waiting_payment', amount: p.total, createdAt: ctx.ts, customer: c, productId: PRODUCT.id + '-' + v,
          productName: products[0].name, qty, ctx, ip: ci.ip }).then((x) => x.ok === false && console.error('utmify waiting:', x.status, x.body)).catch(() => {});
        order.pix = { code: r.pix_copy_paste || r.qr_code_image, qr: null };
        out = { pix: order.pix, ctx: signCtx(ctx, VENO_KEY) };   // o navegador devolve ao consultar o status (plano B do webhook)
      } else {
        const k = b.card || {};
        if (!k.token) return { code: 422, body: { error: 'Dados do cartão ausentes' } };
        const inst = Math.min(12, Math.max(1, parseInt(k.installments, 10) || 1));
        const card = { token: k.token }; if (k.three_ds) card.three_ds = k.three_ds;
        const r = await veno('POST', '/api/v1/charges', { method: 'credit_card', amount: p.total, installments: inst, external_id: id,
          description: 'Pedido ' + id, customer, card, ...track });
        id = order.id = r.id; order.gatewayId = r.id;
        if (r.requires_action && r.three_ds && r.three_ds.redirect_url)
          return { code: 200, body: { id, status: 'pending', live: LIVE, total: p.total, redirect: r.three_ds.redirect_url } };
        order.status = PAID.has(r.status) ? 'paid' : FAILED.has(r.status) ? 'failed' : 'pending';
        if (order.status === 'failed') return { code: 402, body: { error: 'Pagamento recusado. Tente outro cartão ou use Pix.' } };
      }
    } catch (e) {
      console.error('veno:', e.status, e.message, JSON.stringify(e.detail || {}).slice(0, 300));
      return { code: e.status === 400 || e.status === 422 ? 422 : 502,
        body: { error: e.status === 400 || e.status === 422 ? 'Pagamento recusado. Confira os dados e tente novamente.' : 'Não foi possível processar o pagamento agora. Tente novamente.' } };
    }
  } else if (method === 'pix') {
    order.pix = { code: '00020126-MODO-TESTE-' + id + '-nenhum-pagamento-real', qr: null };
    out = { pix: order.pix };
  } else {
    order.status = 'paid'; // modo teste: aprova
  }
  if (!process.env.VERCEL || !LIVE) { try { const all = loadOrders(); all[id] = order; saveOrders(all); } catch {} }
  return { code: 200, body: { id, status: order.status, live: LIVE, total: p.total, ...out } };
}

// Pagamento confirmado -> Purchase (Meta CAPI) + pedido pago (Utmify) + pedido de rastreio (TrackerOrders).
// Chamada pelo webhook da Veno e, como plano B, pela consulta de status. Tudo idempotente (ids fixos).
async function onPaid(id, ctxToken) {
  if (!LIVE || !UUID.test(id)) return { ignored: 'sem id válido' };
  let ch;
  try { ch = await veno('GET', '/api/v1/charges/' + id); } catch { return { ignored: 'não confirmou' }; }
  if (!PAID.has(ch.status)) return { ignored: 'status ' + ch.status };   // só dispara quando está realmente PAGO na Veno
  const ctx = readCtx(ctxToken, VENO_KEY) || {};
  const pr = ch.payer || ch.customer || {};
  const customer = { name: ctx.nm || pr.name || '', email: ctx.em || pr.email || '', phone: ctx.ph || pr.phone || '', document: ctx.cp || pr.document || '' };
  const address = { city: pr.city || '', state: pr.state || '', zip_code: pr.zip_code || '' };
  const v = offer(ctx.v), qty = ctx.q || 1, amount = ch.amount;
  const pid = PRODUCT.id + '-' + v;
  const pname = (v === 'int' ? 'Árvore menor Área Interna' : 'Árvore Natal Vovó Lúcia Área Externa') + (qty > 1 ? ' x' + qty : '');
  const paidAt = ch.paid_at ? Date.parse(ch.paid_at) : Date.now();
  const [meta, utm, trk] = await Promise.all([
    metaPurchase({ id, amount, customer, address, ctx, productId: pid, qty }),
    utmifyOrder({ id, status: 'paid', amount, createdAt: ctx.ts, paidAt, customer, productId: pid, productName: pname, qty, ctx }),
    ctx.ad ? trackerOrder({ id, amount, customer, address: ctx.ad, items: [{ name: pname, qty, price: Math.round(amount / qty) / 100 }] }) : { skipped: 'sem dados do pedido' },
  ]);
  if (meta.ok === false) console.error('meta purchase:', meta.status, meta.body);
  if (utm.ok === false) console.error('utmify paid:', utm.status, utm.body);
  if (trk.ok === false) console.error('tracker:', trk.status, trk.body);
  return { meta: meta.ok ?? meta.skipped, utmify: utm.ok ?? utm.skipped, tracker: trk.ok ?? trk.skipped, retry: trk.ok === false };
}

// ao vivo: consulta direto na Veno (sem depender de disco, que na Vercel é temporário)
async function orderStatus(id, ctxToken) {
  if (LIVE && UUID.test(id)) {
    try { const r = await veno('GET', '/api/v1/charges/' + id); if (PAID.has(r.status) && ctxToken) await onPaid(id, ctxToken).catch(() => {}); return { id, status: PAID.has(r.status) ? 'paid' : FAILED.has(r.status) ? 'failed' : 'pending', total: r.amount }; }
    catch (e) { return e.status === 404 ? null : { id, status: 'pending' }; }
  }
  const o = loadOrders()[id];
  return o ? { id: o.id, status: o.status, total: o.pricing.total, method: o.method, email: o.customer.email } : null;
}

// ---- rotas ----
// vídeos precisam de "Range" (Safari/celular exigem; também permite avançar o vídeo)
function serveVideo(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Não encontrado');
    const base = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (!m || (m[1] === '' && m[2] === '')) {
      res.writeHead(200, { ...base, 'content-length': st.size });
      return fs.createReadStream(file).pipe(res);
    }
    let start = m[1] === '' ? st.size - Number(m[2]) : Number(m[1]);
    let end = m[1] === '' || m[2] === '' ? st.size - 1 : Math.min(Number(m[2]), st.size - 1);
    if (!(start >= 0) || start > end || start >= st.size) {
      res.writeHead(416, { 'content-range': 'bytes */' + st.size }); return res.end();
    }
    res.writeHead(206, { ...base, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  });
}

function serveFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) return /\.[a-z0-9]{2,5}$/i.test(file) ? send(res, 404, 'Não encontrado') : serveFile(res, path.join(PUBLIC, 'index.html'));
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': /\.(png|webp|jpe?g|woff2?|svg|gif)$/i.test(file) ? 'public, max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff' });
    res.end(buf);
  });
}

export const handler = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = decodeURIComponent(url.pathname);
    if (p === '/api/index') p = url.searchParams.get('p') || p; // rewrite da Vercel

    if (req.method === 'GET' && p === '/api/config')
      return send(res, 200, { product: PRODUCT, coupon: COUPON, pixPct: PIX_PCT, offers: OFFERS, live: LIVE, venoKey: LIVE ? await publishableKey().catch(() => '') : '', maxQty: MAX_QTY });
    if (req.method === 'POST' && p === '/api/pricing') {
      const b = await readJson(req); const qty = Math.min(MAX_QTY, Math.max(1, parseInt(b.qty, 10) || 1));
      return send(res, 200, { pix: pricing(qty, 'pix', b.v), card: pricing(qty, 'card', b.v) });
    }
    if (req.method === 'POST' && p === '/api/order') {
      const r = await createOrder(await readJson(req), req); return send(res, r.code, r.body);
    }
    if (req.method === 'POST' && p === '/api/webhook/veno') {
      const body = await readJson(req);
      const out = await onPaid(String(((body && body.data) || {}).id || ''), url.searchParams.get('c'));
      return send(res, out.retry ? 502 : 200, { ok: !out.retry, ...out });   // 502 => a Veno tenta de novo
    }
    const m = p.match(/^\/api\/order\/([A-Za-z0-9-]+)$/);
    if (req.method === 'GET' && m) { const s = await orderStatus(m[1], url.searchParams.get('c')); return s ? send(res, 200, s) : send(res, 404, { error: 'não encontrado' }); }
    // só no modo teste: simular pagamento do Pix
    const sim = p.match(/^\/api\/order\/([A-Z0-9]+)\/simulate-paid$/);
    if (req.method === 'POST' && sim && !LIVE) {
      const all = loadOrders(); if (!all[sim[1]]) return send(res, 404, { error: 'não encontrado' });
      all[sim[1]].status = 'paid'; saveOrders(all); return send(res, 200, { ok: true });
    }

    if (p === '/checkout' || p === '/checkout/') return serveFile(res, path.join(PUBLIC, 'checkout.html'));
    if (p === '/' || p.startsWith('/products/')) return serveFile(res, path.join(PUBLIC, 'index.html'));

    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Proibido');
    if (file.toLowerCase().endsWith('.mp4')) return serveVideo(req, res, file);
    return serveFile(res, file);
  } catch (e) {
    console.error(e.message); return send(res, 400, { error: 'Requisição inválida' });
  }
};

if (!process.env.VERCEL) {
  http.createServer(handler).listen(PORT, () => console.log(`Loja em http://localhost:${PORT}  |  pagamentos: ${LIVE ? 'VENO PAYMENTS (real)' : 'MODO TESTE (simulado)'}`));
}
