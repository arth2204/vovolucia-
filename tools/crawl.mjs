// Copia o site no ar para ./mirror (HTML por rota + assets em /cdn)
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(process.argv[2]);          // pasta do projeto
const OUT = path.join(ROOT, 'mirror');
const ORIGIN = 'https://vovolucia.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36';

const read = async (f) => (await fs.readFile(path.join(ROOT, f), 'utf8')).split(/\r?\n/).filter(Boolean);
const routes = new Set(['/', '/collections/all', '/cart']);
for (const f of ['data/urls_products.txt', 'data/urls_pages.txt', 'data/urls_collections.txt'])
  for (const u of await read(f)) routes.add(new URL(u).pathname);

const BLOCK_SRC = /yampi|dooki|fbevents|connect\.facebook|mythad|adaether|funmora|ks-la\.net|ap4r\.com|googletagmanager|monorail|shopifysvc|perf-kit|merchantwidget|origin_trials|shop_events_listener|webmcp|trekkie|shopify-pay/i;
const BLOCK_INLINE = /yampi|dooki|fbq\(|mythad|adaether|funmora|monorail|trekkie|gtag\(|Shopify\.analytics|ShopifyAnalytics/i;

const assetMap = new Map(); // url original -> caminho local
const queue = [];
let active = 0;

function localFor(u) {
  const url = new URL(u);
  let p = decodeURIComponent(url.pathname);
  const ext = path.extname(p) || '';
  const base = p.slice(0, p.length - ext.length);
  const q = url.search ? '__' + crypto.createHash('sha1').update(url.search).digest('hex').slice(0, 8) : '';
  return '/cdn/' + url.host.replace(/[^a-z0-9.]/gi, '_') + base + q + ext;
}

async function download(u, isCss = false) {
  if (assetMap.has(u)) return assetMap.get(u);
  const local = localFor(u);
  assetMap.set(u, local);
  const file = path.join(OUT, local);
  try {
    await fs.access(file);
    if (!isCss && !local.endsWith('.css')) return local;
  } catch {}
  const r = await fetch(u, { headers: { 'user-agent': UA }, redirect: 'follow' }).catch(() => null);
  if (!r || !r.ok) { console.log('FALHOU', u, r && r.status); return local; }
  let buf = Buffer.from(await r.arrayBuffer());
  if (local.endsWith('.css')) buf = Buffer.from(await fixCss(buf.toString('utf8'), u), 'utf8');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buf);
  return local;
}

async function fixCss(css, baseUrl) {
  const re = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/g;
  const found = [...css.matchAll(re)];
  for (const m of found) {
    const ref = m[2];
    if (ref.startsWith('data:') || ref.startsWith('#')) continue;
    let abs; try { abs = new URL(ref, baseUrl).href; } catch { continue; }
    const loc = await download(abs);
    css = css.split(m[0]).join(`url(${loc})`);
  }
  return css;
}

const CDN = /(?:https?:)?\/\/(cdn\.shopify\.com|fonts\.shopifycdn\.com|extensions\.shopifycdn\.com)(\/[^\s"'<>()\\,;]*)/g;
const CDN_ESC = /(?:https?:)?\\\/\\\/(cdn\.shopify\.com|fonts\.shopifycdn\.com|extensions\.shopifycdn\.com)((?:\\\/)[^\s"'<>()\\,;]*(?:\\\/[^\s"'<>()\\,;]*)*)/g;

async function processHtml(html) {
  // remove scripts bloqueados
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, body) => {
    const src = (attrs.match(/src=["']([^"']+)["']/i) || [])[1] || '';
    if (src) return BLOCK_SRC.test(src) ? '' : m;
    return BLOCK_INLINE.test(body) ? '' : m;
  });
  html = html.replace(/<link[^>]+(?:yampi|dooki|mythad|googletagmanager|shopifysvc)[^>]*>/gi, '');
  html = html.replace(/<noscript>[\s\S]*?facebook\.com\/tr[\s\S]*?<\/noscript>/gi, '');
  // domínio próprio -> relativo
  html = html.replace(/https?:\\?\/\\?\/vovolucia\.com/g, (m) => '').replace(/\/\/vovolucia\.com/g, '');
  // assets CDN
  const urls = new Set();
  for (const m of html.matchAll(CDN)) urls.add('https://' + m[1] + m[2].replace(/&amp;/g, '&'));
  const tasks = [];
  for (const u of urls) tasks.push(download(u).then((l) => [u, l]));
  const done = await Promise.all(tasks);
  for (const [u, l] of done) {
    const noProto = u.replace('https:', '');
    const encoded = u.replace(/&/g, '&amp;');
    for (const form of [encoded, u, '//' + encoded.slice(8), noProto]) html = html.split(form).join(l);
  }
  // versão escapada em JSON
  for (const m of [...html.matchAll(CDN_ESC)]) {
    const u = 'https://' + m[1] + m[2].replace(/\\\//g, '/');
    const l = await download(u);
    html = html.split(m[0]).join(l.replace(/\//g, '\\/'));
  }
  return html;
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const it = items[i++]; await fn(it); }
  }));
}

const list = [...routes];
let ok = 0;
await pool(list, 2, async (route) => {
  const file0 = path.join(OUT, 'pages', route === '/' ? '_home' : route.replace(/^\//, '').replace(/\//g, '__')) + '.html';
  try { await fs.access(file0); ok++; return; } catch {}
  let r = null;
  for (let t = 0; t < 8; t++) {
    await new Promise((x) => setTimeout(x, 700));
    r = await fetch(ORIGIN + route, { headers: { 'user-agent': UA } }).catch(() => null);
    if (r && r.status !== 429) break;
    await new Promise((x) => setTimeout(x, 4000 * (t + 1)));
  }
  if (!r || !r.ok) { console.log('PAGINA FALHOU', route, r && r.status); return; }
  const html = await processHtml(await r.text());
  const file = path.join(OUT, 'pages', route === '/' ? '_home' : route.replace(/^\//, '').replace(/\//g, '__')) + '.html';
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html);
  ok++;
  if (ok % 20 === 0) console.log('paginas', ok, '/', list.length, 'assets', assetMap.size);
});
console.log('FIM paginas', ok, 'assets', assetMap.size);
