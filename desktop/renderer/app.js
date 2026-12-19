const api = window.izsiz;
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

let settings = {};
const items = [];

let strings = window.STRINGS.tr;
const t = (key, ...args) => {
  const v = strings[key];
  return typeof v === 'function' ? v(...args) : v;
};

function applyLanguage() {
  const lang = settings.uiLang === 'tr' ? 'tr' : 'en';
  strings = window.STRINGS[lang];
  document.documentElement.lang = lang;
  document.title = t('appName');
  document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((n) => { n.innerHTML = t(n.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((n) => { n.placeholder = t(n.dataset.i18nPlaceholder); });
  $('#cm-hint').textContent = t(settings.platform === 'darwin' ? 'contextHintMac' : 'contextHintWin');
  items.forEach(updateItem);
  updateSummary();
  updateInspectSummary();
}

const BADGE = { jpeg: 'JPG', png: 'PNG', webp: 'WEBP', gif: 'GIF', svg: 'SVG', heif: 'HEIC', pdf: 'PDF', ooxml: 'OFFICE', odf: 'ODF', zip: 'ZIP', mp4: 'VIDEO', mp3: 'MP3', text: 'TXT' };
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
}

const fmtSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

// ---------------------------------------------------------------- sekmeler

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));
let currentTab = 'files';
function selectTab(name) {
  currentTab = name;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== `tab-${name}`; });
}

// ---------------------------------------------------------------- ayarlar

function renderSettings() {
  document.querySelectorAll('[data-setting]').forEach((i) => { i.checked = !!settings[i.dataset.setting]; });
  $('#watch').checked = !!settings.clipboardWatch;
  $('#outdir-label').textContent = settings.outDir || t('outDefault');
  $('#outdir-reset').hidden = !settings.outDir;
  $('#lang').value = settings.lang || 'auto';
}

$('#lang').addEventListener('change', async (e) => {
  settings = await api.setSettings({ lang: e.target.value });
  applyLanguage();
  renderSettings();
});

document.querySelectorAll('[data-setting]').forEach((i) => i.addEventListener('change', async () => {
  settings = await api.setSettings({ [i.dataset.setting]: i.checked });
  renderSettings();
}));
$('#watch').addEventListener('change', async (e) => {
  settings = await api.setSettings({ clipboardWatch: e.target.checked });
  renderSettings();
  toast(t(e.target.checked ? 'watchOn' : 'watchOff'));
});
$('#outdir-change').addEventListener('click', async () => { settings = await api.pickOutDir(); renderSettings(); });
$('#outdir-reset').addEventListener('click', async () => { settings = await api.setSettings({ outDir: '' }); renderSettings(); });
api.onSettings((s) => {
  const langChanged = s.uiLang !== settings.uiLang;
  settings = s;
  if (langChanged) applyLanguage();
  renderSettings();
});

async function initContextMenu() {
  $('#contextmenu').checked = await api.contextMenuStatus();
  $('#contextmenu').addEventListener('change', async (e) => {
    const on = await api.setContextMenu(e.target.checked);
    e.target.checked = on;
    toast(t(on ? 'contextAdded' : 'contextRemoved'));
  });
}

// ---------------------------------------------------------------- dosyalar

const drop = $('#drop');
// Sürükle-bırak: dosya yollarını pencere verir
api.onDrop((e) => {
  const zone = currentTab === 'inspect' ? $('#idrop') : drop;
  zone.classList.toggle('over', e.type === 'enter' || e.type === 'over');
  if (e.type !== 'drop' || !e.paths.length) return;
  if (currentTab === 'inspect') inspectPaths(e.paths);
  else { selectTab('files'); addPaths(e.paths); }
});
$('#pick-files').addEventListener('click', async () => addPaths(await api.pickFiles()));
$('#pick-folder').addEventListener('click', async () => addPaths(await api.pickFolder()));

// Yapıştır: panoda link, görsel ya da dosya mı olduğunu kendisi anlar. Temizi kendiliğinden panoya geri konur, diske kaydedilmez.
async function pasteAny() {
  const r = await api.paste();
  if (r.paths.length) {
    if (currentTab === 'inspect') inspectPaths(r.paths);
    else { selectTab('files'); addPaths(r.paths, { pasted: r }); }
    return;
  }
  if (!r.text.trim()) { toast(t('pasteEmpty')); return; }
  selectTab('links');
  linkIn.value = r.text;
  const c = await runLinkClean(true);
  if (!c) return;
  if (c.text === r.text) { toast(t('alreadyClean')); return; }
  if ((await api.clipSeq()) !== r.seq) return; // kısa link açılırken başka bir şey kopyalandı
  await api.writeClipboard(c.text);
  toast(t('cleanedCopied'));
}
document.querySelectorAll('.paste-any').forEach((b) => b.addEventListener('click', pasteAny));
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'v' || e.shiftKey || e.altKey) return;
  if (e.target.closest('input, textarea, select, [contenteditable]')) return; // metin kutusunda normal yapıştırma
  if (currentTab === 'settings') return;
  e.preventDefault();
  pasteAny();
});

async function copyOutput(item) {
  const kind = await api.copyFile(item.outPath);
  toast(t(kind === 'image' ? 'imageCopied' : 'fileCopied'));
}
$('#clear-list').addEventListener('click', () => {
  items.length = 0;
  $('#list').replaceChildren();
  updateSummary();
});
api.onExternalPaths((paths) => { selectTab('files'); addPaths(paths); });

let queue = Promise.resolve();
async function addPaths(paths, { pasted = null } = {}) {
  if (!paths || !paths.length) return;
  const files = await api.expand(paths);
  if (!files.length) { toast(t('noSupported')); return; }
  const batch = files.map((f) => ({ ...f, status: 'wait', pasted: !!pasted }));
  for (const item of batch) {
    items.push(item);
    item.node = renderItem(item);
    $('#list').append(item.node);
    queue = queue.then(() => processItem(item));
  }
  if (pasted) queue = queue.then(() => copyBatch(batch, pasted)).catch(() => toast(t('copyFailed')));
  updateSummary();
}

// Görsel kopyalandıysa görsel, dosya kopyalandıysa dosya olarak panoya döner
async function copyBatch(batch, { image, seq }) {
  const ok = batch.filter((i) => i.status === 'ok');
  if (!ok.length || (await api.clipSeq()) !== seq) return; // o arada başka bir şey kopyalandıysa dokunma
  if (image) await api.copyFile(ok[0].outPath);
  else await api.copyFiles(ok.map((i) => i.outPath));
  toast(image ? t('pastedCleaned') : t('pastedFiles', ok.length));
}

async function reencode(data, type) {
  const blob = new Blob([data], { type: MIME[type] });
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  canvas.getContext('2d').drawImage(bmp, 0, 0);
  bmp.close();
  const out = await canvas.convertToBlob({ type: MIME[type], quality: 0.92 });
  return new Uint8Array(await out.arrayBuffer());
}

async function processItem(item) {
  item.status = 'busy';
  updateItem(item);
  try {
    const r = await api.clean(item.path, { pasted: item.pasted });
    Object.assign(item, r);
    if (r.ok && r.needsReencode) {
      const data = await reencode(r.data, r.type);
      const saved = await api.save(item.path, data, { pasted: item.pasted });
      item.outPath = saved.outPath;
      item.removed = [...r.removed, t('redrawn')];
      delete item.data;
    }
    item.status = r.ok ? 'ok' : r.type ? 'err' : 'skip';
  } catch (e) {
    item.status = 'err';
    item.error = String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  }
  updateItem(item);
  updateSummary();
}

function renderItem(item) {
  const li = el('li', 'item');
  const head = el('div', 'item-head');
  head.append(el('span', 'badge'), el('div', 'meta'), el('span', 'pill'), el('span', 'chev', '›'));
  head.querySelector('.meta').append(el('div', 'name', item.name), el('div', 'sub'));
  head.addEventListener('click', () => li.classList.toggle('open'));
  li.append(head, el('div', 'item-body'));
  return li;
}

function updateItem(item) {
  const n = item.node;
  n.querySelector('.badge').textContent = BADGE[item.type] || item.name.split('.').pop().toUpperCase().slice(0, 5);
  const pill = n.querySelector('.pill');
  const sub = n.querySelector('.sub');
  const found = item.found || [];
  if (item.status === 'wait' || item.status === 'busy') {
    pill.className = 'pill wait';
    pill.textContent = t(item.status === 'busy' ? 'cleaning' : 'waiting');
    sub.textContent = fmtSize(item.size);
  } else if (item.status === 'ok') {
    pill.className = 'pill ok';
    pill.textContent = t('cleaned');
    const file = item.outPath.split(/[\\/]/).pop();
    sub.textContent = found.length ? t('foundN', found.length, file) : t('foundNone', file);
  } else {
    pill.className = item.status === 'skip' ? 'pill skip' : 'pill err';
    pill.textContent = t(item.status === 'skip' ? 'unsupported' : 'error');
    sub.textContent = item.error || '';
  }

  const body = n.querySelector('.item-body');
  body.replaceChildren();
  if (item.status !== 'ok') return;
  const left = el('div');
  left.append(el('h3', null, t('foundTitle')));
  const fl = el('ul', 'found');
  if (!found.length) fl.append(el('li', 'none', t('nothingReadable')));
  for (const f of found) {
    const li = el('li');
    li.append(el('b', null, f.label), el('span', 'val', f.value));
    fl.append(li);
  }
  left.append(fl);
  const right = el('div');
  right.append(el('h3', null, t('removedTitle')));
  const rl = el('ul');
  for (const r of item.removed || []) rl.append(el('li', null, r));
  right.append(rl);
  body.append(left, right);
  if (item.warnings && item.warnings.length) body.append(el('div', 'warns', item.warnings.join(' ')));
  const actions = el('div', 'actions');
  const unsaved = item.pasted && !item.savedPath;
  const show = el('button', 'btn small', t(unsaved ? 'saveFile' : 'showInFolder'));
  show.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!unsaved) { api.show(item.savedPath || item.outPath); return; }
    try { item.savedPath = await api.saveClean(item.outPath); } catch { toast(t('saveFailed')); return; }
    toast(t('fileSaved'));
    updateItem(item);
  });
  const isImage = ['jpeg', 'png', 'webp', 'gif', 'heif'].includes(item.type);
  const copy = el('button', 'btn small primary', t(isImage ? 'copyImage' : 'copyFile'));
  copy.addEventListener('click', (e) => { e.stopPropagation(); copyOutput(item); });
  actions.append(copy);
  actions.append(show);
  body.append(actions);
}

function updateSummary() {
  $('#list-wrap').hidden = items.length === 0;
  drop.classList.toggle('compact', items.length > 0);
  const ok = items.filter((i) => i.status === 'ok').length;
  const err = items.filter((i) => i.status === 'err').length;
  const skip = items.filter((i) => i.status === 'skip').length;
  const pending = items.length - ok - err - skip;
  const parts = [t('sumCleaned', ok)];
  if (pending) parts.push(t('sumQueued', pending));
  if (err) parts.push(t('sumErrors', err));
  if (skip) parts.push(t('sumSkipped', skip));
  $('#summary').textContent = parts.join(' · ');
}

// ---------------------------------------------------------------- incele

const inspected = [];
const idrop = $('#idrop');
$('#inspect-pick').addEventListener('click', async () => inspectPaths(await api.pickFiles()));
$('#inspect-clear').addEventListener('click', () => {
  inspected.length = 0;
  $('#inspect-list').replaceChildren();
  updateInspectSummary();
});

const RISK_KEY = { high: 'riskHigh', medium: 'riskMedium', low: 'riskLow', none: 'riskNone' };

async function inspectPaths(paths) {
  if (!paths || !paths.length) return;
  const files = await api.expand(paths);
  if (!files.length) { toast(t('noSupported')); return; }
  for (const f of files) {
    const card = el('article', 'icard');
    const entry = { ...f, card };
    inspected.unshift(entry);
    $('#inspect-list').prepend(card);
    renderInspectHead(entry, null);
    updateInspectSummary();
    try {
      entry.result = await api.inspect(f.path);
    } catch (e) {
      entry.result = { ok: false, error: String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') };
    }
    renderInspect(entry);
  }
}

function updateInspectSummary() {
  $('#inspect-wrap').hidden = inspected.length === 0;
  idrop.classList.toggle('compact', inspected.length > 0);
  $('#inspect-summary').textContent = t('inspectCount', inspected.length);
}

function renderInspectHead(entry, r) {
  const head = el('header', 'icard-head');
  const meta = el('div', 'meta');
  meta.append(el('div', 'name', entry.name), el('div', 'sub', fmtSize(entry.size)));
  const badge = el('span', 'badge', BADGE[r && r.type] || entry.name.split('.').pop().toUpperCase().slice(0, 5));
  let pill;
  if (!r) pill = el('span', 'pill wait', t('inspecting'));
  else if (!r.ok) pill = el('span', 'pill err', r.type ? t('error') : t('unsupported'));
  else pill = el('span', `pill risk-${r.risk}`, t(RISK_KEY[r.risk]));
  head.append(badge, meta, pill);
  entry.card.replaceChildren(head);
}

function renderInspect(entry) {
  const r = entry.result;
  renderInspectHead(entry, r);
  const card = entry.card;
  if (!r.ok) {
    card.append(el('p', 'ierror', r.error || ''));
    return;
  }
  card.append(el('p', `headline risk-${r.risk}`, r.headline));

  const tech = r.groups.find((g) => g.id === 'tech');
  for (const g of r.groups) {
    if (g.id === 'tech') continue;
    card.append(renderGroup(g));
  }
  if (tech) {
    const box = renderGroup(tech);
    box.hidden = true;
    const toggle = el('button', 'btn small ghost tech-toggle', t('showTech', tech.items.length));
    toggle.addEventListener('click', () => {
      box.hidden = !box.hidden;
      toggle.textContent = box.hidden ? t('showTech', tech.items.length) : t('hideTech');
    });
    card.append(toggle, box);
  }
  if (r.sections.length) {
    const sec = el('div', 'isections');
    sec.append(el('h4', null, t('sectionsTitle')));
    const chips = el('div', 'chips left');
    r.sections.forEach((x) => chips.append(el('span', null, x)));
    sec.append(chips);
    card.append(sec);
  }
  if (r.warnings.length) card.append(el('div', 'warns', r.warnings.join(' ')));

  const actions = el('div', 'actions');
  const clean = el('button', 'btn small primary', t('cleanThis'));
  clean.addEventListener('click', () => { selectTab('files'); addPaths([entry.path]); });
  const remove = el('button', 'btn small ghost', t('remove'));
  remove.addEventListener('click', () => {
    inspected.splice(inspected.indexOf(entry), 1);
    card.remove();
    updateInspectSummary();
  });
  actions.append(clean, remove);
  card.append(actions);
}

function renderGroup(g) {
  const box = el('section', `igroup g-${g.id}`);
  const head = el('div', 'igroup-head');
  head.append(el('h3', null, g.title));
  if (g.id !== 'tech') head.append(el('span', `dot risk-${g.risk}`, t(RISK_KEY[g.risk])));
  box.append(head, el('p', 'ghint', g.hint));
  const list = el('ul', g.id === 'tech' ? 'irows tech' : 'irows');
  for (const it of g.items) {
    const li = el('li', `irow risk-${it.risk}`);
    const label = el('div', 'ilabel', it.label);
    if (it.source) label.append(el('span', 'isource', t('from', it.source)));
    const value = el('div', 'ivalue', it.value);
    li.append(label, value);
    if (it.hint) li.append(el('div', 'ihint', it.hint));
    if (it.coords) {
      const row = el('div', 'iactions');
      const map = el('button', 'btn small', t('openMap'));
      map.title = t('openMapHint');
      map.addEventListener('click', () => api.openMap(it.coords.lat, it.coords.lon));
      const copy = el('button', 'btn small ghost', t('copyValue'));
      copy.addEventListener('click', async () => { await api.writeClipboard(it.value); toast(t('copiedValue')); });
      row.append(map, copy);
      li.append(row);
    }
    list.append(li);
  }
  box.append(list);
  return box;
}

// ---------------------------------------------------------------- linkler

const linkIn = $('#link-in');
let lastCleaned = '';

let linkRun = 0;
let linkTimer = null;

// Önce anında yerel temizlik; kısa link varsa ve ayar açıksa ardından asıl adres sorulur.
async function runLinkClean(now = false) {
  const run = ++linkRun;
  clearTimeout(linkTimer);
  const text = linkIn.value;
  if (!text.trim()) return showLinks(null);
  const r = await api.cleanText(text);
  if (run !== linkRun) return null;
  showLinks(r);
  if (!r.short) return r;
  if (!settings.expandShort) { $('#link-details').append(el('div', 'note', t('expandHint'))); return r; }
  if (!now) await new Promise((done) => { linkTimer = setTimeout(done, 500); });
  $('#link-details').replaceChildren(el('div', 'muted', t('expanding')));
  const full = await api.expandText(text);
  return run === linkRun ? showLinks(full) : null;
}

function showLinks(r) {
  const details = $('#link-details');
  details.replaceChildren();
  if (!r) { $('#link-out').textContent = ''; $('#copy-out').disabled = true; return null; }
  lastCleaned = r.text;
  $('#link-out').textContent = r.text;
  $('#copy-out').disabled = false;
  for (const l of r.links) {
    const row = el('div', 'tagrow');
    if (l.site) row.append(el('span', 'tag site', l.site));
    if (l.removed.length) l.removed.forEach((k) => row.append(el('span', 'tag', k)));
    else row.append(el('span', 'muted', t('noTracking')));
    details.append(row);
    l.warnings.forEach((w) => details.append(el('div', 'note', w)));
  }
  if (r.invisibleRemoved) details.append(el('div', 'note', t('invisibleRemoved', r.invisibleRemoved)));
  return r;
}

linkIn.addEventListener('input', () => runLinkClean());
$('#copy-out').addEventListener('click', async () => {
  await api.writeClipboard(lastCleaned);
  toast(t('linkCopied'));
});
// Metin kutusuna görsel veya dosya yapıştırılırsa
linkIn.addEventListener('paste', (e) => {
  if (e.clipboardData.getData('text/plain')) return;
  e.preventDefault();
  pasteAny();
});

api.onClipboardCleaned((it) => {
  $('#history-wrap').hidden = false;
  const li = el('li');
  const t = new Date(it.at);
  li.append(el('time', null, `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`), el('code', null, it.cleaned));
  $('#history').prepend(li);
});

// ---------------------------------------------------------------- başlat

(async () => {
  settings = await api.getSettings();
  if (settings.platform === 'darwin') document.body.classList.add('mac');
  applyLanguage();
  renderSettings();
  initContextMenu();
  const pending = await api.ready();
  if (pending.length) addPaths(pending);
})();
