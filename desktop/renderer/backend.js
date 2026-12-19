// Arayüzün kullandığı window.izsiz API'si. Temizleme motoru burada, pencerenin içinde çalışır;
// dosya, pano, tepsi ve menü işleri Rust tarafındadır (src-tauri).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { open } from '@tauri-apps/plugin-dialog';
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import {
  cleanFile, cleanName, cleanText, expandText, hasShortLink, SUPPORTED_EXTENSIONS, localizeResult, localizeTextResult, CLEAN_SUFFIX, inspectFile,
} from '../../core/src/index.js';

const REENCODABLE = new Set(['jpeg', 'png', 'webp']);
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?)$/i;
const basename = (p) => String(p).split(/[\\/]/).pop();

const MSG = {
  tr: { cleaned: 'Link temizlendi', image: 'Görsel temizlendi', imageBody: 'Kopyaladığınız görseldeki meta veriler silindi', invisible: (n) => `${n} görünmez karakter silindi`, tooBig: 'Dosya 2 GB’den büyük.' },
  en: { cleaned: 'Link cleaned', image: 'Image cleaned', imageBody: 'Metadata was removed from the image you copied', invisible: (n) => `${n} invisible characters removed`, tooBig: 'The file is larger than 2 GB.' },
};

let settings = {};
const lang = () => (settings.uiLang === 'tr' ? 'tr' : 'en');
const msg = () => MSG[lang()];

function useSettings(s) {
  settings = s;
  return s;
}

// ------------------------------------------------------------ dosyalar

class TooBig extends Error {}

async function readBytes(path) {
  try {
    return new Uint8Array(await invoke('read_file', { path }));
  } catch (e) {
    if (String(e).includes('too-big')) throw new TooBig();
    throw new Error(String(e));
  }
}

// pasted: yapıştırılan dosyanın temizi diske kaydedilmez, panoda kullanılmak üzere geçici klasörde durur
function writeOutput(srcPath, data, pasted) {
  const name = cleanName(basename(srcPath), { random: settings.randomName, suffix: CLEAN_SUFFIX[lang()] });
  return invoke('write_output', data, {
    headers: { 'x-src': encodeURIComponent(srcPath), 'x-name': encodeURIComponent(name), 'x-pasted': pasted ? '1' : '0' },
  });
}

async function clean(path, { pasted = false } = {}) {
  let bytes;
  try { bytes = await readBytes(path); } catch (e) { if (e instanceof TooBig) return { ok: false, error: msg().tooBig }; throw e; }
  const r = localizeResult(await cleanFile(bytes, basename(path), settings), lang());
  if (!r.ok) return r;
  if (settings.strict && REENCODABLE.has(r.type)) return { ...r, needsReencode: true }; // arayüzde yeniden çizilir
  const outPath = await writeOutput(path, r.data, pasted);
  return { ...r, data: undefined, outPath };
}

async function save(srcPath, data, { pasted = false } = {}) {
  // Yeniden çizilen görüntüye tarayıcının eklediği profil vb. de kalmasın
  const bytes = new Uint8Array(data);
  const r = await cleanFile(bytes, basename(srcPath), { ...settings, keepOrientation: false });
  return { outPath: await writeOutput(srcPath, r.ok ? r.data : bytes, pasted) };
}

async function inspect(path) {
  let bytes;
  try { bytes = await readBytes(path); } catch (e) { if (e instanceof TooBig) return { ok: false, error: msg().tooBig }; throw e; }
  return inspectFile(bytes, basename(path), { lang: lang() });
}

// ------------------------------------------------------------ pano

let lastClip = '';

// Kısa linkler yalnızca ayar açıksa ve metinde kısa link varsa sorulur
const hop = (url) => invoke('expand_hop', { url });
const cleanLocal = (text) => cleanText(text, { strict: settings.strict });
async function cleanAny(text) {
  const r = cleanLocal(text);
  return settings.expandShort && hasShortLink(r) ? expandText(text, { strict: settings.strict }, hop) : r;
}

async function writeClipboard(text) {
  await invoke('clip_write_text', { text });
  lastClip = text;
  return true;
}

// Temiz dosyayı panoya koy. Görselse görüntü olarak (sohbetlere yapıştırılır), değilse dosya olarak.
async function copyFile(path) {
  const image = IMAGE_EXT.test(path);
  let kind = await invoke('clip_copy_file', { path, image });
  if (kind === 'rgba') {
    const blob = new Blob([await readBytes(path)]);
    const bmp = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    await invoke('clip_set_rgba', new Uint8Array(px.buffer), {
      headers: { 'x-width': String(canvas.width), 'x-height': String(canvas.height) },
    });
    kind = 'image';
  }
  lastClip = await invoke('clip_read_text');
  return kind;
}

async function copyFiles(paths) {
  await invoke('clip_copy_files', { paths });
  lastClip = await invoke('clip_read_text');
}

// Pano izleme: kopyalanan linklerdeki takip kodları ve görsellerdeki meta veriler anında silinir.
// İçerik sadece yeni bir şey kopyalanınca okunur.
const cleanedListeners = [];
let lastSeq = -1;
let ticking = false;

async function notify(title, body) {
  try {
    let ok = await isPermissionGranted();
    if (!ok) ok = (await requestPermission()) === 'granted';
    if (ok) sendNotification({ title, body });
  } catch { /* bildirim yoksa sessizce geç */ }
}

// Yalnızca kişisel olmayan bilgi içeren görselleri yeniden yazmaya değmez (ör. her ekran görüntüsündeki renk profili)
const HARMLESS = /^(ICC renk profili|Dosya sistemi bilgileri|Ek PNG parçası)/;

async function cleanClipboardImage(seq) {
  const bytes = new Uint8Array(await invoke('clip_watched_image'));
  if (!bytes.length) return;
  const r = await cleanFile(bytes, '', { ...settings, strict: false });
  if (!r.ok || (!r.found.length && r.removed.every((x) => HARMLESS.test(x)))) return;
  const ext = { jpeg: 'jpg', png: 'png', heif: 'heic' }[r.type];
  if (!ext) return;
  const now = await invoke('clip_replace_image', r.data, { headers: { 'x-seq': String(seq), 'x-ext': ext } });
  if (now == null) return; // o arada başka bir şey kopyalandı
  lastSeq = now;
  const found = localizeResult(r, lang()).found.map((f) => f.label);
  const item = { at: Date.now(), image: true, cleaned: found.length ? `${msg().image}: ${[...new Set(found)].slice(0, 5).join(', ')}` : msg().image };
  cleanedListeners.forEach((cb) => cb(item));
  if (!document.hasFocus()) notify(msg().image, msg().imageBody);
}

async function cleanClipboardText() {
  const text = await invoke('clip_read_text');
  if (!text || text === lastClip || text.length > 20000) return;
  // Kopyalanan resim/dosya varsa panoya dokunma (yalnızca düz metin değiştirilir)
  if (await invoke('clip_has_non_text')) { lastClip = text; return; }
  lastClip = text;
  const r = localizeTextResult(await cleanAny(text), lang());
  if (r.text === text) { if (r.expandFailed) lastClip = ''; return; } // aynı link tekrar kopyalanırsa yeniden dene
  if ((await invoke('clip_read_text')) !== text) return; // kısa link açılırken başka bir şey kopyalandı
  await writeClipboard(r.text);
  const item = {
    at: Date.now(), original: text, cleaned: r.text,
    removed: r.links.flatMap((l) => l.removed), invisible: r.invisibleRemoved, warnings: r.links.flatMap((l) => l.warnings),
  };
  cleanedListeners.forEach((cb) => cb(item));
  if (!document.hasFocus()) {
    notify(msg().cleaned, r.links.length ? r.links.map((l) => l.cleaned).join('\n').slice(0, 200) : msg().invisible(r.invisibleRemoved));
  }
}

// Panonun değiştiğini Rust haber verir (sayfa zamanlayıcıları pencere gizliyken donar)
let pendingSeq = null;

listen('clip-changed', async (e) => {
  pendingSeq = e.payload;
  if (ticking) return;
  ticking = true;
  while (pendingSeq != null) {
    const seq = pendingSeq;
    pendingSeq = null;
    if (seq === lastSeq || !settings.clipboardWatch) continue;
    try {
      await cleanClipboardText();
      await cleanClipboardImage(seq);
    } catch (err) { invoke('dev_log', { msg: `clipboard: ${err}` }); }
  }
  ticking = false;
});

// ------------------------------------------------------------ API

// Geliştirme: arayüz hataları terminale yazılır
window.addEventListener('error', (e) => invoke('dev_log', { msg: `JS error: ${e.message} @ ${e.filename}:${e.lineno}` }));
window.addEventListener('unhandledrejection', (e) => invoke('dev_log', { msg: `JS rejection: ${e.reason}` }));

const pick = (r) => (r == null ? [] : Array.isArray(r) ? r : [r]);

window.izsiz = {
  getSettings: async () => useSettings(await invoke('settings_get')),
  setSettings: async (patch) => useSettings(await invoke('settings_set', { patch })),
  pickFiles: async () => pick(await open({ multiple: true })),
  pickFolder: async () => pick(await open({ directory: true })),
  pickOutDir: async () => {
    const dir = await open({ directory: true, canCreateDirectories: true });
    return dir ? window.izsiz.setSettings({ outDir: dir }) : settings;
  },
  expand: (paths) => invoke('expand', { paths, exts: SUPPORTED_EXTENSIONS }),
  clean,
  save,
  inspect,
  show: (p) => revealItemInDir(p),
  openMap: (lat, lon) => {
    const la = Number(lat), lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
    // Uygulama içinden ağ kapalı; harita varsayılan tarayıcıda, yalnızca kullanıcı isterse açılır
    return openUrl(`https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=17/${la}/${lo}`);
  },
  cleanText: async (text) => {
    const r = cleanLocal(text);
    return { ...localizeTextResult(r, lang()), short: hasShortLink(r) };
  },
  expandText: async (text) => localizeTextResult(await cleanAny(text), lang()),
  writeClipboard,
  paste: () => invoke('clip_paste'),
  copyFile,
  copyFiles,
  clipSeq: () => invoke('clip_seq'),
  saveClean: (path) => invoke('save_clean', { path }),
  ready: () => invoke('renderer_ready'),
  contextMenuStatus: () => invoke('contextmenu_status'),
  setContextMenu: (on) => invoke('contextmenu_set', { on }),
  onDrop: (cb) => getCurrentWebview().onDragDropEvent((e) => cb(e.payload)),
  onExternalPaths: (cb) => listen('external-paths', (e) => cb(e.payload)),
  onClipboardCleaned: (cb) => cleanedListeners.push(cb),
  onSettings: (cb) => listen('settings', (e) => cb(useSettings(e.payload))),
  log: (m) => invoke('dev_log', { msg: String(m) }),
};
