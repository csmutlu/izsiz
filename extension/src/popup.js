// Eklentinin kendi penceresi: link yapıştırma, görsel/dosya temizleme, ayarlar.
// Aynı sayfa sekmede de açılır (popup.html#tab): tarayıcı, dışarıdan dosya sürüklenince veya dosya seçici
// açılınca küçük pencereyi kapattığı için sürükleme ve seçme orada yapılır.
import { cleanFile, cleanName, cleanText, localizeResult, localizeTextResult, SUPPORTED_EXTENSIONS } from '../../core/src/index.js';

const $ = (id) => document.getElementById(id);
const t = (k, ...a) => chrome.i18n.getMessage(k, a);
const lang = t('lang');
const inTab = location.hash === '#tab';
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

document.documentElement.lang = lang;
document.body.classList.toggle('tab', inTab);
for (const n of document.querySelectorAll('[data-t]')) n.textContent = t(n.dataset.t);
$('link-in').placeholder = t('linkPlaceholder');
$('drop-hint').textContent = t(inTab ? 'dropHintTab' : 'dropHint');
$('pick').accept = SUPPORTED_EXTENSIONS.map((e) => '.' + e).join(',');

function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.remove('show'), 1800);
}

function openTab() {
  chrome.tabs.create({ url: chrome.runtime.getURL('popup.html#tab') });
  window.close();
}
$('open-tab').onclick = openTab;

// ---- ayarlar
chrome.storage.local.get({ links: true, images: true }).then((s) => {
  for (const id of ['links', 'images']) {
    $(id).checked = s[id];
    $(id).onchange = () => chrome.storage.local.set({ [id]: $(id).checked });
  }
});

// ---- linkler
function showLinks() {
  const text = $('link-in').value.trim();
  $('link-result').hidden = !text;
  if (!text) return null;
  const r = localizeTextResult(cleanText(text), lang);
  $('link-out').textContent = r.text;
  const tags = [...new Set(r.links.flatMap((l) => l.removed))].map((k) => el('span', 'tag', k));
  const warns = [...new Set(r.links.flatMap((l) => l.warnings))].map((w) => el('div', 'warn', w));
  $('link-tags').replaceChildren(...(tags.length || warns.length ? [...tags, ...warns] : [el('span', '', t(r.links.length ? 'linkClean' : 'linkNone'))]));
  return r;
}
async function copyLinks() {
  try { await navigator.clipboard.writeText($('link-out').textContent); toast(t('copied')); } catch { toast(t('copyFailed')); }
}
$('link-in').oninput = (e) => {
  const r = showLinks();
  if (r?.links.length && e.inputType === 'insertFromPaste') copyLinks(); // yapıştırınca temizi hemen panoda
};
$('link-copy').onclick = copyLinks;

// ---- dosyalar
const COPYABLE = new Set(['jpeg', 'png', 'webp']);
const MAX = 500 * 1024 * 1024;

// Panoya yalnızca PNG konabiliyor
async function toPng(blob) {
  const bmp = await createImageBitmap(blob);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext('2d').drawImage(bmp, 0, 0);
  bmp.close();
  return c.convertToBlob({ type: 'image/png' });
}
async function copyImage(blob) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(blob) })]);
    toast(t('imageCopied'));
  } catch { toast(t('copyFailed')); }
}

async function addFile(file, pasted) {
  const li = el('li');
  const info = el('div', 'info');
  info.append(el('b', '', file.name), el('small', '', t('cleaning')));
  li.append(info);
  $('files').prepend(li);
  let r;
  try {
    r = file.size > MAX ? { ok: false, error: t('tooBig') } : localizeResult(await cleanFile(new Uint8Array(await file.arrayBuffer()), file.name), lang);
  } catch (e) { r = { ok: false, error: String(e?.message || e) }; }
  if (!r.ok) { info.lastChild.replaceWith(el('div', 'bad', r.error)); return; }

  const blob = new Blob([r.data], { type: file.type });
  const url = URL.createObjectURL(blob);
  if (file.type.startsWith('image/')) {
    const img = el('img');
    img.alt = '';
    img.onerror = () => img.remove();
    img.src = url;
    li.prepend(img);
  }
  const list = el('ul');
  if (r.found.length) for (const f of r.found) list.append(el('li', '', `${f.label}: ${f.value}`));
  info.lastChild.replaceWith(el('small', '', r.found.length ? t('removedFound') : t('nothingFound')), list);
  for (const w of r.warnings) info.append(el('div', 'warn', w));

  const actions = el('div', 'actions');
  if (COPYABLE.has(r.type)) {
    const b = el('button', 'primary', t('copy'));
    b.onclick = () => copyImage(blob);
    actions.append(b);
  }
  const save = el('button', '', t('download'));
  save.onclick = () => {
    const a = el('a');
    a.href = url;
    a.download = cleanName(file.name, { random: true });
    a.click();
  };
  actions.append(save);
  info.append(actions);
  if (pasted && COPYABLE.has(r.type)) copyImage(blob);
  else if (pasted) info.append(el('small', '', t('noFileCopy')));
}
async function addFiles(files, pasted = false) {
  for (const f of [...files]) await addFile(f, pasted);
}

$('drop').onclick = () => (inTab ? $('pick').click() : openTab());
$('pick').onchange = () => { addFiles($('pick').files).finally(() => { $('pick').value = ''; }); };

// Düğme gerçek bir yapıştırma başlatır; gerisi ⌘V ile aynı yoldan (aşağıdaki olay) yürür.
// Pano yalnızca düğmeye basılınca okunur.
let pasted = false;
$('paste').onclick = () => {
  pasted = false;
  $('link-in').focus();
  $('link-in').select();
  document.execCommand('paste');
  if (!pasted) toast(t('pasteEmpty'));
};

addEventListener('paste', (e) => {
  pasted = e.clipboardData.files.length > 0 || !!e.clipboardData.getData('text/plain').trim();
  const files = e.clipboardData.files;
  // Excel gibi uygulamalar metnin yanına resmini de koyar: metin esas alınır
  const beside = files.length === 1 && files[0].name === 'image.png' && e.clipboardData.getData('text/plain').trim();
  if (files.length && !(beside && !/^https?:\/\/\S+$/.test(beside))) { e.preventDefault(); addFiles(files, files.length === 1); return; }
  if (e.target === $('link-in')) return;
  const text = e.clipboardData.getData('text/plain');
  if (!text) return;
  e.preventDefault();
  $('link-in').value = text;
  if (showLinks()?.links.length) copyLinks();
});

let depth = 0;
const dragging = (on) => document.body.classList.toggle('dragging', on);
addEventListener('dragenter', (e) => { e.preventDefault(); depth++; dragging(true); });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; dragging(false); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  depth = 0;
  dragging(false);
  if (e.dataTransfer.files.length) { addFiles(e.dataTransfer.files); return; }
  const text = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
  if (text) { $('link-in').value = text; showLinks(); }
});

$('link-in').focus();
