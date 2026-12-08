// Rastreamento server-side: Meta (Conversions API) e Utmify.
// Tudo sem banco de dados: o contexto do cliente (fbp, fbc, IP, UTMs...) viaja assinado
// dentro da callback_url do Pix e volta no webhook da Veno quando o pagamento é confirmado.
import crypto from 'node:crypto';

export const META_PIXEL_ID = process.env.META_PIXEL_ID || '2173751473282777';
const META_TOKEN = () => (process.env.META_CAPI_TOKEN || process.env.meta_capi_token || '').trim();
const UTMIFY_TOKEN = () => (process.env.UTMIFY_API_TOKEN || process.env.utmify_api_token || '').trim();

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const digits = (s) => String(s || '').replace(/\D/g, '');
const norm = (s) => String(s || '').trim().toLowerCase();
const hashed = (v) => (v ? [sha(v)] : undefined);

// ---- contexto criptografado (AES-256-GCM): ninguém lê nem adultera os dados do cliente na URL ----
const secret = (key) => crypto.createHash('sha256').update('vl-ctx:' + key).digest();
export function signCtx(ctx, key) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', secret(key), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(ctx), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
export function readCtx(token, key) {
  try {
    const raw = Buffer.from(String(token || ''), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', secret(key), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}

// ---- TrackerOrders: cria o pedido de rastreio (e-mail com o código) só depois de PAGO ----
const TRACKER_URL = 'https://api.trackerorders.online/functions/v1/create-order';
export async function trackerOrder({ id, amount, customer, address, items }) {
  const key = (process.env.TRACKER_WEBHOOK_KEY || '').trim(), anon = (process.env.TRACKER_ANON_KEY || '').trim();
  if (!key || !anon) return { skipped: 'sem TRACKER_WEBHOOK_KEY/TRACKER_ANON_KEY' };
  const phone = digits(customer.phone);
  const body = {
    webhook_key: key, customer_name: customer.name, customer_email: customer.email,
    customer_phone: phone ? '+' + (phone.startsWith('55') && phone.length > 11 ? phone : '55' + phone) : '',
    customer_cpf: digits(customer.document || customer.cpf), customer_address: address,
    order_items: JSON.stringify(items), total_value: Math.round(amount) / 100,
    external_order_id: 'pix-veno-' + id,   // fixo: webhook e consulta usam o mesmo, sem pedido duplicado
  };
  const r = await post(TRACKER_URL, body, { authorization: 'Bearer ' + anon });
  let j = {}; try { j = JSON.parse(r.body); } catch {}
  return { ...r, ok: r.ok && j.success !== false, tracking_code: j.tracking_code, duplicate: j.duplicate, pending_credits: j.pending_credits };
}

export function clientInfo(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0];
  return { ip, ua: String(req.headers['user-agent'] || '').slice(0, 300), origin: host ? proto + '://' + host : '' };
}

async function post(url, body, headers = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal });
    const txt = await r.text();
    return { ok: r.ok, status: r.status, body: txt.slice(0, 300) };
  } catch (e) { return { ok: false, status: 0, body: String(e.message) }; } finally { clearTimeout(t); }
}

// ---- Meta Conversions API: Purchase (só quando pago) ----
export async function metaPurchase({ id, amount, customer, address, ctx, productId, qty }) {
  const token = META_TOKEN();
  if (!token) return { skipped: 'sem META_CAPI_TOKEN' };
  const c = ctx || {};
  const name = String(customer.name || '').trim().split(/\s+/);
  const phone = digits(customer.phone); const ph = phone ? (phone.startsWith('55') && phone.length > 11 ? phone : '55' + phone) : '';
  let fbc = c.fbc || '';
  if (!fbc && c.fbclid) fbc = 'fb.1.' + (c.ts || Date.now()) + '.' + c.fbclid;
  const user = {
    em: hashed(norm(customer.email)), ph: hashed(ph),
    fn: hashed(norm(name[0])), ln: hashed(norm(name.slice(1).join(' '))),
    ct: hashed(norm(address.city).replace(/\s+/g, '')), st: hashed(norm(address.state)), zp: hashed(digits(address.zip_code || address.cep)),
    country: hashed('br'), external_id: hashed(digits(customer.document || customer.cpf)),
    client_ip_address: c.ip || undefined, client_user_agent: c.ua || undefined,
    fbp: c.fbp || undefined, fbc: fbc || undefined,
  };
  Object.keys(user).forEach((k) => user[k] === undefined && delete user[k]);
  const value = Math.round(amount) / 100;
  const ev = {
    event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: 'purchase-' + id,
    action_source: 'website', event_source_url: c.url || undefined, user_data: user,
    custom_data: { currency: 'BRL', value, order_id: id, content_type: 'product', content_ids: [productId], num_items: qty || 1,
      contents: [{ id: productId, quantity: qty || 1, item_price: value / (qty || 1) }] },
  };
  return post('https://graph.facebook.com/v21.0/' + META_PIXEL_ID + '/events', { data: [ev], access_token: token });
}

// ---- Utmify: pedido pendente (Pix gerado) e pago ----
const utcStamp = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
export async function utmifyOrder({ id, status, amount, createdAt, paidAt, customer, productId, productName, qty, ctx, ip }) {
  const token = UTMIFY_TOKEN();
  if (!token) return { skipped: 'sem UTMIFY_API_TOKEN' };
  const c = ctx || {};
  const body = {
    orderId: id, platform: 'Veno', paymentMethod: 'pix', status,
    createdAt: utcStamp(createdAt || Date.now()), approvedDate: status === 'paid' ? utcStamp(paidAt || Date.now()) : null, refundedAt: null,
    customer: { name: customer.name, email: customer.email, phone: digits(customer.phone) || null, document: digits(customer.document || customer.cpf) || null, country: 'BR', ip: c.ip || ip || undefined },
    products: [{ id: productId, name: productName, planId: null, planName: null, quantity: qty || 1, priceInCents: Math.round(amount / (qty || 1)) }],
    trackingParameters: { src: c.src || null, sck: c.sck || null, utm_source: c.utm_source || null, utm_campaign: c.utm_campaign || null,
      utm_medium: c.utm_medium || null, utm_content: c.utm_content || null, utm_term: c.utm_term || null },
    commission: { totalPriceInCents: Math.round(amount), gatewayFeeInCents: 0, userCommissionInCents: Math.round(amount) },
    isTest: false,
  };
  return post('https://api.utmify.com.br/api-credentials/orders', body, { 'x-api-token': token });
}
