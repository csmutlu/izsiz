// Paylaşım linklerindeki takip / hesap parametrelerini siler.
// Örn. https://x.com/a/status/1?s=19&t=AbC -> https://x.com/a/status/1
// React Native'in URL sınıfı eksik olduğu için kendi ayrıştırıcımızı kullanıyoruz.
import { cleanInvisible } from './text.js';
import { GENERIC, AMBIGUOUS, SHARE_VALUE, REF_FUNCTIONAL, SIGNED, AUTH_HOST, PAGE_SUB, SITES, SHORT, REDIRECTS } from './linkrules.js';

export const EXPAND_FAILED = 'Kısa link açılamadı: link silinmiş olabilir, internet yoktur ya da site adresi vermedi. Linkteki kod duruyor.';

const compile = (list) => ({
  exact: new Set(list.filter((x) => !x.endsWith('*'))),
  prefix: list.filter((x) => x.endsWith('*')).map((x) => x.slice(0, -1)),
});
const hit = (set, k) => set.exact.has(k) || set.prefix.some((p) => k.startsWith(p));

// "google.*" -> google.com, google.com.tr, google.de ...; diğerleri alan adı ve alt alanları.
// Eşleşirse alt alan önekini ("www." gibi) döndürür, eşleşmezse null.
const TLD = '(?:com|org|net|co|[a-z]{2})(?:\\.[a-z]{2})?';
function hostRe(h) {
  const any = h.endsWith('.*');
  const base = (any ? h.slice(0, -2) : h).replace(/\./g, '\\.');
  return new RegExp(`^((?:[a-z0-9_-]+\\.)*)${base}${any ? `\\.${TLD}` : ''}$`);
}

const GEN = compile(GENERIC);
const SITE_RULES = SITES.map((s) => ({
  ...s, res: s.hosts.map(hostRe), keep: s.keep && compile(s.keep), drop: compile(s.drop), itemKeep: compile(s.itemKeep),
}));
const WRAPPERS = REDIRECTS.map(([h, path, to]) => ({ re: hostRe(h), path, to }));

function findSite(host) {
  for (const s of SITE_RULES) {
    for (const re of s.res) {
      const m = re.exec(host);
      if (m) return { ...s, page: PAGE_SUB.test(m[1]) };
    }
  }
  return null;
}

function decode(s) {
  try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; }
}

const splitParams = (q) => q.split('&').filter(Boolean);
// "&amp;utm_source" gibi HTML'den kalma adlar da tanınır
const keyOf = (p) => decode(p.split('=')[0]).replace(/^(amp;)+/i, '');
const valueOf = (p) => { const i = p.indexOf('='); return i < 0 ? '' : decode(p.slice(i + 1)); };

function isTracker(k, value, host) {
  if (hit(GEN, k)) return true;
  if (k === 'ref' || k === 'referral' || k === 'rel_ref') return !REF_FUNCTIONAL.test(host);
  return AMBIGUOUS.has(k) && SHARE_VALUE.test(value);
}

// l.facebook.com/l.php?u=..., google.com/url?q=... gibi linklerin içindeki asıl adres
function unwrap(host, path, query) {
  for (const { re, path: pre, to } of WRAPPERS) {
    if (!re.test(host) || !pre.test(path)) continue;
    const raw = query.slice(1);
    const q = {};
    for (const p of splitParams(raw)) q[keyOf(p).toLowerCase()] ??= valueOf(p);
    let targets = typeof to === 'function' ? [to(path, q, raw)] : to.map((k) => q[k]);
    for (let t of targets) {
      if (!t) continue;
      if (/^https?%3A/i.test(t)) t = decode(t);
      if (/^https?:\/\/[^/?#\s]+\.[^\s]+$/i.test(t)) return t;
      // AMP ve benzerleri şemasız yazar: /amp/s/ornek.com/haber
      if (typeof to === 'function' && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t)) return 'https://' + t + (/\/amp|ampproject/.test(host + path) ? query : '');
    }
  }
  return null;
}

export function cleanUrl(raw, depth = 0) {
  const m = /^(https?:\/\/)([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(raw);
  if (!m) return { original: raw, cleaned: raw, removed: [], warnings: [], site: null };
  let [, scheme, host, path, query = '', hash = ''] = m;
  const removed = [];
  const warnings = [];
  const lhost = host.toLowerCase().replace(/:\d+$/, '');

  const inner = depth < 5 && unwrap(lhost, path, query);
  if (inner) {
    const r = cleanUrl(inner, depth + 1);
    r.original = raw;
    if (r.removed[0] !== 'yönlendirme sarmalayıcısı') r.removed.unshift('yönlendirme sarmalayıcısı');
    return r;
  }

  const params = splitParams(query.slice(1));
  // İmzalı veya oturum açma linkleri tek karakter değişse bozulur
  if (AUTH_HOST.test(lhost) || params.some((p) => SIGNED.has(keyOf(p).toLowerCase()))) {
    return { original: raw, cleaned: raw, removed, warnings, site: null };
  }

  const site = findSite(lhost);
  const item = site?.page && site.item?.exec(path);
  const keep = item ? site.itemKeep : site?.page ? site.keep : null;

  const kept = [];
  for (const p of params) {
    const key = keyOf(p);
    const k = key.toLowerCase();
    const drop = keep ? !hit(keep, k) : isTracker(k, valueOf(p), lhost) || (site && hit(site.drop, k));
    if (drop) removed.push(key);
    else kept.push(p);
  }

  // Adresin yol kısmındaki izler
  const before = path;
  if (site?.name === 'Amazon') {
    if (item) path = `/dp/${item[1]}`;
    else path = path.replace(/\/ref=[^/]*/g, '');
    if (path !== before) removed.push('ürün adı / yönlendirme yolu');
  } else {
    const ref = /\/ref=[^/]*$/.exec(path);
    if (ref) { path = path.slice(0, ref.index); removed.push('ref'); }
    const fixed = site?.page && site.fix ? site.fix(path) : path;
    if (fixed !== path) { path = fixed; removed.push('paylaşan bilgisi (adres yolunda)'); }
  }
  const session = path.replace(/;(jsessionid|phpsessid|sid)=[^/;?#]*/gi, '');
  if (session !== path) { path = session; removed.push('oturum kimliği'); }

  // Mobil alt alan adı, linkin telefondan paylaşıldığını gösterir
  if (site?.name === 'X / Twitter') host = host.replace(/^(mobile|m)\./i, '');
  if (site?.name === 'Facebook' && /^(m|mbasic|web|touch|lite)\./i.test(host)) host = 'www.facebook.com';

  // "#utm_source=..." veya "#xtor=..." gibi parçalar; "#bolum" ve "#:~:text=" kalır
  if (/^#[^=&/!:]+=/.test(hash)) {
    const parts = splitParams(hash.slice(1));
    const ok = parts.filter((p) => !isTracker(keyOf(p).toLowerCase(), valueOf(p), lhost));
    if (ok.length !== parts.length) {
      for (const p of parts) if (!ok.includes(p)) removed.push('#' + keyOf(p));
      hash = ok.length ? '#' + ok.join('&') : '';
    }
  } else if (/^#(echobox|xtor)/i.test(hash)) { removed.push(hash); hash = ''; }

  let short = null;
  for (const [hre, name, pre] of SHORT) {
    if (hre.test(lhost) && (!pre || pre.test(path))) {
      short = name;
      warnings.push(`${name} kısa paylaşım linki: içindeki kod paylaşan hesabı gösterebilir ve internetsiz açılamaz. Linki tarayıcıda açıp adres çubuğundaki tam adresi tekrar temizleyin.`);
      break;
    }
  }

  if (/^https/i.test(scheme)) host = host.replace(/:443$/, '');

  // Silinecek bir şey yoksa link harfi harfine aynı kalsın
  const same = !removed.length && host === m[2];
  const cleaned = same ? raw : scheme + host + path + (kept.length ? '?' + kept.join('&') : '') + hash;
  return { original: raw, cleaned, removed, warnings, site: site ? site.name : null, short };
}

const URL_RE = new RegExp('\\bhttps?:\\/\\/[^\\s<>"\'`{}|\\\\^\\u00a0\\u2000-\\u200f\\u2028-\\u202f\\u3000]+', 'gi');

// Metindeki tüm linkleri ve görünmez karakterleri temizler.
export function cleanText(input, { strict = false, expanded = null } = {}) {
  const inv = cleanInvisible(input, { strict });
  const links = [];
  const text = inv.text.replace(URL_RE, (u) => {
    // Sondaki noktalama işaretleri linkin parçası değil
    const tail = /[.,;:!?)\]>»"'’]+$/.exec(u);
    let trail = '';
    if (tail) {
      trail = tail[0];
      u = u.slice(0, -trail.length);
      const opens = (u.match(/\(/g) || []).length, closes = (u.match(/\)/g) || []).length;
      if (trail.startsWith(')') && opens > closes) { u += ')'; trail = trail.slice(1); }
    }
    let r = cleanUrl(u);
    if (r.short && expanded?.has(r.cleaned)) {
      const e = expanded.get(r.cleaned);
      r = e ? { ...e, original: u, removed: [...new Set([...r.removed, ...e.removed])] } : { ...r, warnings: [EXPAND_FAILED] };
    }
    links.push(r);
    return r.cleaned + trail;
  });
  return { text, links, invisibleRemoved: inv.removed, spacesNormalized: inv.spaces };
}
