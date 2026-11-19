// Arayüzün kullandığı window.izsiz API'si. Temizleme motoru burada, pencerenin içinde çalışır;
// dosya, pano, tepsi ve menü işleri Rust tarafındadır (src-tauri).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { open } from '@tauri-apps/plugin-dialog';
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import {
  cleanFile, cleanName, cleanText, SUPPORTED_EXTENSIONS, localizeResult, localizeTextResult, CLEAN_SUFFIX, inspectFile,
} from '../../core/src/index.js';

const REENCODABLE = new Set(['jpeg', 'png', 'webp']);
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?)$/i;
const basename = (p) => String(p).split(/[\\/]/).pop();

const MSG = {
  tr: { cleaned: 'Link temizlendi', invisible: (n) => `${n} görünmez karakter silindi`, tooBig: 'Dosya 2 GB’den büyük.' },
  en: { cleaned: 'Link cleaned', invisible: (n) => `${n} invisible characters removed`, tooBig: 'The file is larger than 2 GB.' },
};

let settings = {};
const lang = () => (settings.uiLang === 'tr' ? 'tr' : 'en');
const msg = () => MSG[lang()];

function useSettings(s) {
  const watchChanged = !!s.clipboardWatch !== !!settings.clipboardWatch;
  settings = s;
  if (watchChanged) applyWatch();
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

function writeOutput(srcPath, data) {
  const name = cleanName(basename(srcPath), { random: settings.randomName, suffix: CLEAN_SUFFIX[lang()] });
  return invoke('write_output', data, {
    headers: { 'x-src': encodeURIComponent(srcPath), 'x-name': encodeURIComponent(name) },
  });
}

async function clean(path) {
  let bytes;
  try { bytes = await readBytes(path); } catch (e) { if (e instanceof TooBig) return { ok: false, error: msg().tooBig }; throw e; }
  const r = localizeResult(await cleanFile(bytes, basename(path), settings), lang());
  if (!r.ok) return r;
  if (settings.strict && REENCODABLE.has(r.type)) return { ...r, needsReencode: true }; // arayüzde yeniden çizilir
  const outPath = await writeOutput(path, r.data);
  return { ...r, data: undefined, outPath };
}

async function save(srcPath, data) {
  // Yeniden çizilen görüntüye tarayıcının eklediği profil vb. de kalmasın
  const bytes = new Uint8Array(data);
  const r = await cleanFile(bytes, basename(srcPath), { ...settings, keepOrientation: false });
  return { outPath: await writeOutput(srcPath, r.ok ? r.data : bytes) };
}

async function inspect(path) {
  let bytes;
  try { bytes = await readBytes(path); } catch (e) { if (e instanceof TooBig) return { ok: false, error: msg().tooBig }; throw e; }
  return inspectFile(bytes, basename(path), { lang: lang() });
}

// ------------------------------------------------------------ pano

let lastClip = '';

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

// Pano izleme: kopyalanan linklerdeki takip kodları anında silinir
const cleanedListeners = [];
let watchTimer = null;
let ticking = false;

async function notify(title, body) {
  try {
    let ok = await isPermissionGranted();
    if (!ok) ok = (await requestPermission()) === 'granted';
    if (ok) sendNotification({ title, body });
  } catch { /* bildirim yoksa sessizce geç */ }
}

async function cleanClipboardText() {
  const text = await invoke('clip_read_text');
  if (!text || text === lastClip || text.length > 20000) return;
  // Kopyalanan resim/dosya varsa panoya dokunma (yalnızca düz metin değiştirilir)
  if (await invoke('clip_has_non_text')) { lastClip = text; return; }
  lastClip = text;
  const r = localizeTextResult(cleanText(text, { strict: settings.strict }), lang());
  if (r.text === text) return;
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

function applyWatch() {
  clearInterval(watchTimer);
  watchTimer = null;
  if (!settings.clipboardWatch) return;
  invoke('clip_read_text').then((t) => { lastClip = t; });
  watchTimer = setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try { await cleanClipboardText(); } catch { /* sonraki turda tekrar */ } finally { ticking = false; }
  }, 700);
}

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
  cleanText: async (text) => localizeTextResult(cleanText(text, { strict: settings.strict }), lang()),
  readClipboard: () => invoke('clip_read_text'),
  writeClipboard,
  paste: () => invoke('clip_paste'),
  copyFile,
  ready: () => invoke('renderer_ready'),
  contextMenuStatus: () => invoke('contextmenu_status'),
  setContextMenu: (on) => invoke('contextmenu_set', { on }),
  onDrop: (cb) => getCurrentWebview().onDragDropEvent((e) => cb(e.payload)),
  onExternalPaths: (cb) => listen('external-paths', (e) => cb(e.payload)),
  onClipboardCleaned: (cb) => cleanedListeners.push(cb),
  onSettings: (cb) => listen('settings', (e) => cb(useSettings(e.payload))),
  log: (m) => invoke('dev_log', { msg: String(m) }),
};
