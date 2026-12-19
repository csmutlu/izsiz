import { cleanText, cleanUrl } from '../../core/src/url.js';

// Linklerde silinecek bir şey yoksa metne hiç dokunmaz (aynı metni döndürür).
export function cleanLinks(text) {
  if (typeof text !== 'string' || !/https?:\/\//i.test(text)) return text;
  const r = cleanText(text);
  return r.links.some((l) => l.cleaned !== l.original) ? r.text : text;
}

// HTML içinde yalnızca link adreslerini ve görünen linkleri temizler.
export function cleanHtml(html) {
  if (typeof html !== 'string' || !/https?:\/\//i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return cleanTree(doc.body) ? doc.body.innerHTML : html;
}

export function cleanTree(root) {
  let changed = false;
  for (const a of root.querySelectorAll('a[href]')) {
    const { cleaned, original } = cleanUrl(a.href);
    if (cleaned !== original) { a.setAttribute('href', cleaned); changed = true; }
  }
  const walk = root.ownerDocument.createTreeWalker(root, 4 /* metin */);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = cleanLinks(n.data);
    if (t !== n.data) { n.data = t; changed = true; }
  }
  return changed;
}
