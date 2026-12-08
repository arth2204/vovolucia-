// Servidor da página + checkout próprio. Sem dependências: node server.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(DIR, 'public');
const ORDERS = process.env.VERCEL ? '/tmp/orders.json' : path.join(DIR, 'orders.json'); // Vercel: disco só em /tmp (temporário)
const PORT = Number(process.env.PORT || 3000);
const MP_TOKEN = process.env.MP_ACCESS_TOKEN || '';   // Mercado Pago (opcional)
const MP_PUBLIC = process.env.MP_PUBLIC_KEY || '';
const LIVE = !!MP_TOKEN;

// ---- produto único ----
const PRODUCT = {
  id: '67990875177022',
  title: 'Árvore de Natal da Vovó Lúcia 1,8m – Espiral com LED, Decoração Completa e Iluminação',
  variant: '1 Árvore Espiral + Enfeites Brinde',
  price: 29790, // centavos
  image: '/images/arvore-de-natal-da-vovo-lucia-18m-espiral-com-led-decoracao-completa-e-iluminacao-vovo-lucia-4565233_4.png',
};
const COUPON = { code: 'VOVO20', pct: 20 };
const PIX_PCT = 5;
const MAX_QTY = 10;

function pricing(qty, method) {
  const subtotal = PRODUCT.price * qty;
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

// ---- Mercado Pago ----
async function mp(method, url, body, idem) {
  const r = await fetch('https://api.mercadopago.com' + url, {
    method,
    headers: { authorization: 'Bearer ' + MP_TOKEN, 'content-type': 'application/json',
      ...(idem ? { 'X-Idempotency-Key': idem } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || 'Erro no gateway'), { status: r.status, detail: j });
  return j;
}

async function createOrder(b) {
  const qty = Math.min(MAX_QTY, Math.max(1, parseInt(b.qty, 10) || 1));
  const method = b.method === 'card' ? 'card' : 'pix';
  const errs = validate(b);
  if (Object.keys(errs).length) return { code: 422, body: { errors: errs } };
  const p = pricing(qty, method);
  const id = 'VL' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
  const [first, ...rest] = str(b.customer.name).split(/\s+/);
  const order = {
    id, createdAt: new Date().toISOString(), status: 'pending', method, qty, pricing: p, live: LIVE,
    customer: { name: str(b.customer.name), email: str(b.customer.email), cpf: digits(b.customer.cpf), phone: digits(b.customer.phone) },
    address: Object.fromEntries(['cep', 'street', 'number', 'complement', 'district', 'city', 'state'].map((k) => [k, str(b.address[k], 100)])),
    product: { id: PRODUCT.id, title: PRODUCT.title },
  };
  const payer = { email: order.customer.email, first_name: first, last_name: rest.join(' '),
    identification: { type: 'CPF', number: order.customer.cpf } };
  let out = {};
  if (LIVE) {
    try {
      if (method === 'pix') {
        const pay = await mp('POST', '/v1/payments', { transaction_amount: p.total / 100, description: PRODUCT.title.slice(0, 200),
          payment_method_id: 'pix', external_reference: id, payer }, id);
        const t = pay.point_of_interaction?.transaction_data || {};
        order.gatewayId = pay.id; order.pix = { code: t.qr_code, qr: t.qr_code_base64 };
        out = { pix: order.pix };
      } else {
        const c = b.card || {};
        if (!c.token || !c.payment_method_id) return { code: 422, body: { error: 'Dados do cartão ausentes' } };
        const inst = Math.min(12, Math.max(1, parseInt(c.installments, 10) || 1));
        const pay = await mp('POST', '/v1/payments', { transaction_amount: p.total / 100, token: c.token, installments: inst,
          payment_method_id: c.payment_method_id, issuer_id: c.issuer_id ? Number(c.issuer_id) : undefined,
          description: PRODUCT.title.slice(0, 200), external_reference: id, payer }, id);
        order.gatewayId = pay.id;
        order.status = pay.status === 'approved' ? 'paid' : pay.status === 'rejected' ? 'failed' : 'pending';
        if (order.status === 'failed') { const o = loadOrders(); o[id] = order; saveOrders(o);
          return { code: 402, body: { error: 'Pagamento recusado pelo banco. Tente outro cartão ou use Pix.' } }; }
      }
    } catch (e) {
      console.error('gateway:', e.status, e.message);
      return { code: 502, body: { error: 'Não foi possível processar o pagamento agora. Tente novamente.' } };
    }
  } else if (method === 'pix') {
    order.pix = { code: '00020126-MODO-TESTE-' + id + '-nenhum-pagamento-real', qr: null };
    out = { pix: order.pix };
  } else {
    order.status = 'paid'; // modo teste: aprova
  }
  const all = loadOrders(); all[id] = order; saveOrders(all);
  return { code: 200, body: { id, status: order.status, live: LIVE, total: p.total, ...out } };
}

async function orderStatus(id) {
  const all = loadOrders(); const o = all[id];
  if (!o) return null;
  if (LIVE && o.status === 'pending' && o.gatewayId) {
    try {
      const pay = await mp('GET', '/v1/payments/' + o.gatewayId);
      if (pay.status === 'approved') { o.status = 'paid'; all[id] = o; saveOrders(all); }
    } catch {}
  }
  return { id: o.id, status: o.status, total: o.pricing.total, method: o.method, email: o.customer.email };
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
      return send(res, 200, { product: PRODUCT, coupon: COUPON, pixPct: PIX_PCT, live: LIVE, mpPublicKey: MP_PUBLIC, maxQty: MAX_QTY });
    if (req.method === 'POST' && p === '/api/pricing') {
      const b = await readJson(req); const qty = Math.min(MAX_QTY, Math.max(1, parseInt(b.qty, 10) || 1));
      return send(res, 200, { pix: pricing(qty, 'pix'), card: pricing(qty, 'card') });
    }
    if (req.method === 'POST' && p === '/api/order') {
      const r = await createOrder(await readJson(req)); return send(res, r.code, r.body);
    }
    const m = p.match(/^\/api\/order\/([A-Z0-9]+)$/);
    if (req.method === 'GET' && m) { const s = await orderStatus(m[1]); return s ? send(res, 200, s) : send(res, 404, { error: 'não encontrado' }); }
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
  http.createServer(handler).listen(PORT, () => console.log(`Loja em http://localhost:${PORT}  |  pagamentos: ${LIVE ? 'MERCADO PAGO (real)' : 'MODO TESTE (simulado)'}`));
}
