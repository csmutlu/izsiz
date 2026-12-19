import { cleanUrl } from '../../core/src/url.js';
import { cleanJpeg } from '../../core/src/jpeg.js';
import { cleanPng, cleanWebp, cleanGif } from '../../core/src/images.js';
import { Report } from '../../core/src/util.js';
import { cleanLinks, cleanHtml, cleanTree } from './links.js';

const on = { links: true, images: true };
const tellPage = () => dispatchEvent(new CustomEvent('izsiz:links', { detail: on.links }));
chrome.storage.local.get(on).then((s) => { Object.assign(on, s); if (!on.links) tellPage(); });
chrome.storage.onChanged.addListener((c) => {
  for (const k of ['links', 'images']) if (c[k]) on[k] = c[k].newValue;
  if (c.links) tellPage();
});

// Seçili metni kopyalama. Sayfa panoya kendi verisini koyduysa onu temizler.
addEventListener('copy', (e) => {
  if (!on.links || !e.clipboardData) return;
  const cd = e.clipboardData;
  if (e.defaultPrevented) {
    for (const [type, fn] of [['text/plain', cleanLinks], ['text/html', cleanHtml]]) {
      const v = cd.getData(type);
      const c = v && fn(v);
      if (c !== v) cd.setData(type, c);
    }
    return;
  }
  const el = e.composedPath()[0];
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    if (el.type === 'password') return;
    const v = el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
    const c = cleanLinks(v);
    if (c !== v) { cd.setData('text/plain', c); e.preventDefault(); }
    return;
  }
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const text = sel.toString();
  const clean = cleanLinks(text);
  const box = document.createElement('div');
  box.append(sel.getRangeAt(0).cloneContents());
  if (!cleanTree(box) && clean === text) return; // temizlenecek bir şey yok, tarayıcı normal kopyalasın
  for (const a of box.querySelectorAll('a[href]')) a.setAttribute('href', a.href);
  cd.setData('text/plain', clean);
  cd.setData('text/html', box.innerHTML);
  e.preventDefault();
});

// Sağ tık → "Bağlantı adresini kopyala" sayfaya haber vermez; menü açılırken adresi geçici olarak temizle.
addEventListener('contextmenu', (e) => {
  if (!on.links) return;
  const a = e.composedPath().find((n) => n instanceof HTMLAnchorElement && n.href);
  if (!a) return;
  const { cleaned, original } = cleanUrl(a.href);
  if (cleaned === original) return;
  const before = a.getAttribute('href');
  a.setAttribute('href', cleaned);
  setTimeout(() => { if (a.getAttribute('href') === cleaned) a.setAttribute('href', before); }, 1000);
}, true);

const CLEANERS = { 'image/jpeg': cleanJpeg, 'image/png': cleanPng, 'image/webp': cleanWebp, 'image/gif': cleanGif };

async function cleanImage(file) {
  const fn = CLEANERS[file.type];
  if (!fn) return file;
  try {
    const opts = { keepOrientation: true, keepColorProfile: false };
    const out = fn(new Uint8Array(await file.arrayBuffer()), opts, new Report());
    const name = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
    return new File([out], name + (/\.[^.]+$/.exec(file.name)?.[0].toLowerCase() ?? ''), { type: file.type });
  } catch { return null; }
}

// Yapıştırılan görseli siteye vermeden önce temizle, sonra aynı olayı temiz dosyayla yeniden gönder.
addEventListener('paste', (e) => {
  if (!on.images || !e.isTrusted || !e.clipboardData) return;
  const files = [...e.clipboardData.files];
  if (!files.some((f) => CLEANERS[f.type])) return;
  const target = e.composedPath()[0];
  const texts = [...e.clipboardData.types].filter((t) => t !== 'Files').map((t) => [t, e.clipboardData.getData(t)]);
  e.preventDefault();
  e.stopImmediatePropagation();
  Promise.all(files.map(cleanImage)).then((cleaned) => {
    const dt = new DataTransfer();
    // Çözülemeyen görseli gizlice kirli göndermek yerine olduğu gibi bırakıp konsola yaz
    cleaned.forEach((f, i) => {
      if (!f) console.warn('Izsiz: image could not be cleaned, pasted as is');
      dt.items.add(f ?? files[i]);
    });
    for (const [t, v] of texts) dt.setData(t, v);
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true });
    // Site olayı işlemediyse (düz düzenleme alanı) görseli tarayıcının yapacağı gibi biz ekleyelim
    if (target.dispatchEvent(ev) && target.isContentEditable) {
      for (const f of dt.files) {
        if (!f.type.startsWith('image/')) continue;
        const r = new FileReader();
        r.onload = () => document.execCommand('insertImage', false, r.result);
        r.readAsDataURL(f);
      }
    }
  });
}, true);
