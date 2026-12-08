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

// ---- contexto assinado (anti-adulteração) ----
const secret = (key) => crypto.createHash('sha256').update('vl-ctx:' + key).digest();
export function signCtx(ctx, key) {
  const body = Buffer.from(JSON.stringify(ctx)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret(key)).update(body).digest('base64url').slice(0, 32);
  return body + '.' + sig;
}
export function readCtx(token, key) {
  try {
    const [body, sig] = String(token || '').split('.');
    const ok = crypto.createHmac('sha256', secret(key)).update(body).digest('base64url').slice(0, 32);
    if (!sig || sig.length !== ok.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(ok))) return null;
    return JSON.parse(Buffer.from(body, 'base64url').toString());
  } catch { return null; }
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
