// Kısa linkleri açma (vt.tiktok.com, t.co, bit.ly ...). Varsayılan olarak kapalıdır.
// Gerçek adresi yalnızca kısaltma servisi bilir. Servise çerezsiz ve hesapsız tek bir istek atılır, dönen adres
// cihazda temizlenir. Yönlendirmeler tek tek izlenir: asıl siteye hiç bağlanılmaz, kısa link bitince durulur.
// Ağ isteğini uygulama verir: hop(url) -> { status, location, body }
import { cleanUrl, cleanText } from './url.js';
import { HOPS } from './linkrules.js';

const MAX_HOPS = 6;
const MAX_LINKS = 10;
export const EXPANDED = 'kısa link kodu';

const PARTS = /^https?:\/\/([^/?#]+)([^?#]*)/i;
const needsHop = (c) => {
  if (c.short) return true;
  const [, host = '', path = ''] = PARTS.exec(c.cleaned) || [];
  return HOPS.some(([h, p]) => h.test(host.toLowerCase()) && p.test(path));
};
const unescapeHtml = (s) => s.replace(/&#x2F;/gi, '/').replace(/&#0*38;|&#x26;|&amp;/gi, '&').replace(/&quot;|&#0*39;/g, '');

function absolute(loc, base) {
  loc = String(loc || '').trim();
  if (/^https?:\/\//i.test(loc)) return loc;
  if (loc.startsWith('//')) return 'https:' + loc;
  if (loc.startsWith('/')) return /^https?:\/\/[^/?#]+/i.exec(base)[0] + loc;
  return null; // snssdk://, intent:// gibi uygulama adresleri
}

// Giriş sayfasına atılırsa asıl adres next=... içinde yazar
function behindLogin(url) {
  const [, , path = ''] = PARTS.exec(url) || [];
  if (!/\/login\b|\/signin\b/i.test(path)) return url;
  const m = /[?&](?:next|redirect_url|continue|session_redirect)=([^&#]+)/i.exec(url);
  if (!m) return null;
  try { return absolute(decodeURIComponent(m[1]), url); } catch { return null; }
}

// Yönlendirmek yerine sayfa gösterenler: adres sayfanın içinde yazar
function fromPage(body, base) {
  const tags = String(body || '').match(/<(?:a|link|meta)\s[^>]*>/gi) || [];
  const attr = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? unescapeHtml(m[1] ?? m[2]) : ''; };
  const usable = (u) => {
    const abs = absolute(u, base);
    if (!abs) return null;
    const c = cleanUrl(abs);
    const path = (PARTS.exec(c.cleaned) || [])[2] || '';
    return path.length > 1 && !needsHop(c) && !/\/login\b/.test(path) ? abs : null;
  };
  for (const t of tags) if (/external_url_click/.test(t)) { const u = absolute(attr(t, 'href'), base); if (u) return u; }
  for (const t of tags) if (/http-equiv\s*=\s*["']?refresh/i.test(t)) { const m = /url\s*=\s*['"]?(.+)$/i.exec(attr(t, 'content')); const u = m && absolute(m[1], base); if (u) return u; }
  for (const t of tags) if (/rel\s*=\s*["']?canonical/i.test(t)) { const u = usable(attr(t, 'href')); if (u) return u; }
  for (const t of tags) if (/["']og:url["']/i.test(t)) { const u = usable(attr(t, 'content')); if (u) return u; }
  return null;
}

// Kısa linki açıp temizler; açılamazsa null
export async function expandUrl(url, hop) {
  let c = cleanUrl(url);
  const first = c.short;
  const seen = new Set();
  const removed = [];
  for (let i = 0; i <= MAX_HOPS; i++) {
    if (!needsHop(c)) {
      // TikTok, Instagram vb. silinmiş linkleri ana sayfaya yollar
      const path = (PARTS.exec(c.cleaned) || [])[2] || '';
      if (c.site && path.length < 2 && first !== 'Kısa link') return null;
      return { ...c, original: url, removed: [...new Set([EXPANDED, ...removed, ...c.removed])] };
    }
    const at = c.cleaned.replace(/^http:/i, 'https:');
    if (i === MAX_HOPS || seen.has(at)) return null;
    seen.add(at);
    removed.push(...c.removed);
    let next;
    try {
      const r = await hop(at);
      if (r.status >= 300 && r.status < 400) next = absolute(r.location, at);
      else if (r.status === 200) next = fromPage(r.body, at);
    } catch { return null; }
    next = next && behindLogin(next);
    if (!next) return null;
    c = cleanUrl(next);
  }
  return null;
}

// cleanText ile aynı sonucu verir, metindeki kısa linkleri de açar.
export async function expandText(input, opts, hop) {
  const first = cleanText(input, opts);
  const shorts = [...new Set(first.links.filter((l) => l.short).map((l) => l.cleaned))].slice(0, MAX_LINKS);
  if (!shorts.length) return first;
  const found = new Map(await Promise.all(shorts.map(async (u) => [u, await expandUrl(u, hop)])));
  const r = cleanText(input, { ...opts, expanded: found });
  r.expandFailed = [...found.values()].filter((v) => !v).length;
  return r;
}

export const hasShortLink = (r) => !!r && r.links.some((l) => l.short);
