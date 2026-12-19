import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, BackHandler, ToastAndroid, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text,
  TextInput, useColorScheme, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import * as MediaLibrary from 'expo-media-library/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File, Directory, Paths } from 'expo-file-system';
import {
  cleanFile, cleanText, cleanName, expandText, hasShortLink, inspectFile, DEFAULT_OPTIONS, localizeResult, localizeTextResult, CLEAN_SUFFIX,
} from '../core/src/index.js';
import { STRINGS, systemLanguage } from './strings.js';
import { canExpand, hop } from './modules/link-hop';
import { clipFiles, clipIsOurs, putFiles } from './modules/clip-files';

const BADGE = { jpeg: 'JPG', png: 'PNG', webp: 'WEBP', gif: 'GIF', svg: 'SVG', heif: 'HEIC', pdf: 'PDF', ooxml: 'OFFICE', odf: 'ODF', zip: 'ZIP', mp4: 'VIDEO', mp3: 'MP3', text: 'TXT' };
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heif: 'image/heic', pdf: 'application/pdf', mp4: 'video/mp4', mp3: 'audio/mpeg', svg: 'image/svg+xml', text: 'text/plain', zip: 'application/zip' };
const REENCODE = { jpeg: SaveFormat.JPEG, png: SaveFormat.PNG, webp: SaveFormat.WEBP, heif: SaveFormat.JPEG };
const IMAGES = new Set(['jpeg', 'png', 'webp', 'gif', 'heif']);
const MAX_SIZE = 400 * 1024 * 1024;

const outDir = () => {
  const d = new Directory(Paths.cache, 'izsiz');
  if (!d.exists) d.create({ intermediates: true });
  return d;
};
const settingsFile = () => new File(Paths.document, 'izsiz-ayarlar.json');
// Galeri bazen tam yolu kodlanmış tek parça olarak verir (content://…/%2Fstorage%2F…%2Ffoto.jpg)
const baseName = (s) => String(s || '').split(/[\\/]/).pop() || 'file';
const nameFromUri = (uri) => {
  let s = uri.split('?')[0];
  try { s = decodeURIComponent(s); } catch { /* olduğu gibi kullan */ }
  return baseName(s);
};
const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp', gif: 'gif', svg: 'svg', heif: 'heic', pdf: 'pdf', mp4: 'mp4', mp3: 'mp3', text: 'txt', zip: 'zip' };
const langOf = (settings) => (settings.lang === 'tr' || settings.lang === 'en' ? settings.lang : systemLanguage());
const translator = (lang) => (key, ...args) => {
  const v = STRINGS[lang][key];
  return typeof v === 'function' ? v(...args) : v;
};

function uniqueFile(dir, name) {
  let f = new File(dir, name);
  const dot = name.lastIndexOf('.');
  for (let i = 2; f.exists; i++) f = new File(dir, dot > 0 ? `${name.slice(0, dot)} (${i})${name.slice(dot)}` : `${name} (${i})`);
  return f;
}

// ------------------------------------------------------------ temizleme akışı

async function processAsset(asset, settings) {
  const lang = langOf(settings);
  const t = translator(lang);
  const src = new File(asset.uri);
  const size = asset.size ?? src.size ?? 0;
  if (size > MAX_SIZE) return { ok: false, error: t('tooBig') };
  const bytes = await src.bytes();
  let srcName = baseName(asset.name);
  const r = localizeResult(await cleanFile(bytes, srcName, settings), lang);
  if (!r.ok) return r;
  if (!srcName.includes('.') && EXT[r.type]) srcName += `.${EXT[r.type]}`;

  let data = r.data;
  let name = cleanName(srcName, { random: settings.randomName, suffix: CLEAN_SUFFIX[lang] });
  let removed = r.removed;

  if (settings.strict && REENCODE[r.type]) {
    // Sıkı mod: görüntüyü sıfırdan yeniden çiz (yön uygulanır), sonra bir kez daha temizle
    const tmp = uniqueFile(outDir(), `tmp-${Date.now()}.${r.type === 'heif' ? 'heic' : r.type}`);
    tmp.create();
    await tmp.write(data);
    const res = await manipulateAsync(tmp.uri, [], { compress: 0.92, format: REENCODE[r.type] });
    tmp.delete();
    const re = await cleanFile(await new File(res.uri).bytes(), name, { ...settings, keepOrientation: false });
    new File(res.uri).delete();
    if (re.ok) {
      data = re.data;
      if (r.type === 'heif') name = name.replace(/\.(heic|heif)$/i, '.jpg');
      removed = [...removed, t('redrawn')];
    }
  }

  const out = uniqueFile(outDir(), name);
  out.create();
  await out.write(data);
  return { ...r, data: undefined, removed, outUri: out.uri, outName: out.name };
}

// Temiz görseli panoya koy (sohbetlere doğrudan yapıştırılabilsin)
async function copyImageFile(uri) {
  try {
    await Clipboard.setImageAsync(await new File(uri).base64());
    return true;
  } catch {
    return false;
  }
}

// Temizlenenleri panoya koy: görsel, PDF, video… Olmazsa (iOS) tek görsel görüntü olarak konur.
async function copyResults(results) {
  // HEIC'i çoğu sohbet uygulaması yapıştıramaz, o yüzden görüntü olarak konur
  if (!results.some((r) => r.type === 'heif')) {
    try {
      if (await putFiles(results.map((r) => r.outUri), results.map((r) => MIME[r.type] || 'application/octet-stream'))) return true;
    } catch { /* aşağıdaki yolu dene */ }
  }
  return results.length === 1 && IMAGES.has(results[0].type) && copyImageFile(results[0].outUri);
}

// ------------------------------------------------------------ inceleme

async function inspectAsset(asset, lang) {
  const src = new File(asset.uri);
  const size = asset.size ?? src.size ?? 0;
  if (size > MAX_SIZE) return { ok: false, error: translator(lang)('tooBig') };
  return inspectFile(await src.bytes(), baseName(asset.name), { lang });
}

const RISK_KEY = { high: 'riskHigh', medium: 'riskMedium', low: 'riskLow', none: 'riskNone' };

function openMap({ lat, lon }) {
  const url = Platform.OS === 'ios'
    ? `https://maps.apple.com/?ll=${lat},${lon}&q=${lat},${lon}`
    : `geo:${lat},${lon}?q=${lat},${lon}`;
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`));
}

// ------------------------------------------------------------ uygulama

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const dark = useColorScheme() === 'dark';
  const c = dark ? DARK : LIGHT;
  const s = makeStyles(c);

  const [tab, setTab] = useState('files');
  const [settings, setSettingsState] = useState({ ...DEFAULT_OPTIONS, randomName: true, nameV: 1, lang: 'auto', autoClip: Platform.OS === 'android', expandShort: false });
  const [items, setItems] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [linkIn, setLinkIn] = useState('');
  const [linkRes, setLinkRes] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastAnim = useRef(new Animated.Value(0)).current;
  const settingsRef = useRef(settings);
  const loaded = useRef(null);
  const ready = useRef(false);
  const queue = useRef(Promise.resolve());
  const onClip = useRef([]); // panodaki temiz dosyalar; liste temizlense de silinmez
  const lang = langOf(settings);
  const t = translator(lang);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(1600),
      Animated.timing(toastAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [toastAnim]);

  // Ayarları yükle / kaydet (yalnızca telefonda, uygulamanın kendi klasöründe)
  if (!loaded.current) {
    loaded.current = (async () => {
      try {
        const f = settingsFile();
        if (f.exists) {
          const saved = { ...settingsRef.current, ...JSON.parse(await f.text()) };
          if (!saved.nameV) { saved.randomName = true; saved.nameV = 1; } // rastgele ad varsayılan oldu
          settingsRef.current = saved;
          setSettingsState(saved);
          if (saved.lastTab === 'inspect') setTab('inspect');
        }
      } catch { /* ilk açılış */ }
      ready.current = true;
    })();
  }
  const setSetting = (key, value) => {
    const next = { ...settingsRef.current, [key]: value };
    settingsRef.current = next;
    setSettingsState(next);
    try {
      const f = settingsFile();
      if (!f.exists) f.create();
      f.write(JSON.stringify(next));
    } catch { /* yoksay */ }
  };

  // Paylaşılan dosyalar son açık olan Dosyalar/İncele sekmesine gider
  useEffect(() => {
    if (ready.current && (tab === 'files' || tab === 'inspect') && settingsRef.current.lastTab !== tab) setSetting('lastTab', tab);
  }, [tab]);

  const updateItem = (id, patch) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const addAssets = useCallback((assets) => {
    if (!assets.length) return;
    setTab('files');
    const fresh = assets.map((a, i) => ({ id: `${Date.now()}-${i}-${Math.random()}`, name: a.name, size: a.size, status: 'wait', asset: a }));
    setItems((list) => [...fresh, ...list]);
    const cleaned = [];
    for (const it of fresh) {
      queue.current = queue.current.then(async () => {
        updateItem(it.id, { status: 'busy' });
        try {
          const r = await processAsset(it.asset, settingsRef.current);
          updateItem(it.id, { ...r, status: r.ok ? 'ok' : r.type ? 'err' : 'skip' });
          if (r.ok) cleaned.push(r);
        } catch (e) {
          updateItem(it.id, { status: 'err', error: String((e && e.message) || e) });
        }
      });
    }
    // Panodan yapıştırılanların temizi panoya geri konur
    if (assets[0].pasted) {
      queue.current = queue.current.then(async () => {
        if (!cleaned.length) return;
        const ok = await copyResults(cleaned);
        if (ok) onClip.current = cleaned.map((r) => r.outUri);
        toast(translator(langOf(settingsRef.current))(ok ? 'pastedCleaned' : 'copyFailed'));
      });
    }
  }, [toast]);

  const inspectAssets = useCallback((assets) => {
    if (!assets.length) return;
    setTab('inspect');
    const fresh = assets.map((a, i) => ({ id: `${Date.now()}-${i}-${Math.random()}`, name: baseName(a.name), size: a.size, asset: a, result: null }));
    setInspections((list) => [...fresh, ...list]);
    for (const it of fresh) {
      queue.current = queue.current.then(async () => {
        let result;
        try {
          result = await inspectAsset(it.asset, langOf(settingsRef.current));
        } catch (e) {
          result = { ok: false, type: 'unknown', error: String((e && e.message) || e) };
        }
        setInspections((list) => list.map((x) => (x.id === it.id ? { ...x, result } : x)));
      });
    }
  }, []);

  // Önce anında yerel temizlik; kısa link varsa ve ayar açıksa ardından asıl adres sorulur.
  const linkRun = useRef(0);
  const [expanding, setExpanding] = useState(false);
  const runLinkClean = useCallback(async (text, { copy = false } = {}) => {
    const run = ++linkRun.current;
    setExpanding(false);
    setLinkIn(text);
    if (!text.trim()) { setLinkRes(null); return; }
    const st = settingsRef.current;
    const tr = translator(langOf(st));
    let r = cleanText(text, { strict: st.strict });
    setLinkRes(localizeTextResult(r, langOf(st)));
    if (hasShortLink(r) && st.expandShort && canExpand) {
      setExpanding(true);
      if (!copy) await new Promise((done) => setTimeout(done, 500)); // yazarken her harfte sorma
      if (run !== linkRun.current) return;
      r = await expandText(text, { strict: st.strict }, hop);
      if (run !== linkRun.current) return;
      setExpanding(false);
      setLinkRes(localizeTextResult(r, langOf(st)));
    }
    if (copy) {
      if (r.text !== text) await Clipboard.setStringAsync(r.text);
      toast(tr(r.expandFailed ? 'expandFailed' : r.text !== text ? 'linkCopied' : 'clipAlreadyClean'));
    }
  }, [toast]);

  // Paylaş menüsünden gelenler (Instagram/X/Galeri → Paylaş → İzsiz).
  // Ağ isteği yapan "çözümleme" kullanılmaz; yalnızca ham veri okunur.
  const handleIncoming = useCallback(async () => {
    await loaded.current;
    let payloads = [];
    try { payloads = Sharing.getSharedPayloads?.() || []; } catch { return; }
    if (!payloads.length) return;
    try { Sharing.clearSharedPayloads(); } catch { /* yoksay */ }
    const texts = payloads.filter((p) => p.shareType === 'text' || p.shareType === 'url').map((p) => p.value);
    const files = payloads.filter((p) => !(p.shareType === 'text' || p.shareType === 'url') && p.value);
    if (texts.length) {
      setTab('links');
      runLinkClean(texts.join('\n'), { copy: true });
    }
    // İncele sekmesi açıkken paylaşılan dosyalar temizlenmez, yalnızca incelenir
    // Uygulama paylaşımla yeniden açılınca sekme sıfırlanabilir; son kullanılan sekmeye bakılır
    const send = settingsRef.current.lastTab === 'inspect' ? inspectAssets : addAssets;
    if (files.length) send(files.map((p) => ({ uri: p.value, name: nameFromUri(p.value), size: null })));
  }, [addAssets, inspectAssets, runLinkClean]);

  useEffect(() => {
    handleIncoming();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') handleIncoming(); });
    return () => sub.remove();
  }, [handleIncoming]);

  // Android: panodaki link ve görseli kendiliğinden temizle. Arka plandaki uygulama panoyu okuyamadığı için
  // bu, uygulama öne gelince (veya hızlı ayarlar kutucuğuna basılınca) bir kez çalışır.
  const clipBusy = useRef(false);
  const lastClip = useRef('');
  const cleanClip = useCallback(async (quick) => {
    if (clipBusy.current) return;
    clipBusy.current = true;
    const st = settingsRef.current;
    const tr = translator(langOf(st));
    let msg = tr('clipAlreadyClean');
    try {
      const files = (await clipIsOurs()) ? null : await clipFiles();
      if (!files) {
        // panodaki dosyayı biz koyduk, zaten temiz
      } else if (files.length) {
        const key = files.map((f) => `${f.name}:${f.size}`).join('|');
        const assets = files.map((f) => ({ uri: f.uri, name: f.name, size: f.size, pasted: true }));
        if (!quick) {
          // İncele açıksa orijinal panoda kalsın ki yapıştırılıp incelenebilsin
          if (key !== lastClip.current && settingsRef.current.lastTab !== 'inspect') { lastClip.current = key; addAssets(assets); }
        } else {
          const ok = [];
          for (const a of assets) {
            const r = await processAsset(a, st);
            if (r.ok) ok.push(r);
            new File(a.uri).delete();
          }
          msg = tr(ok.length && (await copyResults(ok)) ? 'pastedCleaned' : 'copyFailed');
        }
      } else if (await Clipboard.hasImageAsync()) {
        const img = await Clipboard.getImageAsync({ format: 'png' }); // piksellerden yeniden kodlanır, meta veri kalmaz
        const key = img && `${img.data.length}:${img.data.slice(-64)}`;
        if (key && key !== lastClip.current) {
          await Clipboard.setImageAsync(img.data.replace(/^data:[^,]*,/, ''));
          const now = await Clipboard.getImageAsync({ format: 'png' });
          lastClip.current = now ? `${now.data.length}:${now.data.slice(-64)}` : key;
          msg = tr('pastedCleaned');
          if (!quick) toast(msg);
        }
      } else {
        const text = await Clipboard.getStringAsync();
        if (!text) msg = tr('clipboardEmpty');
        else if (text.length <= 20000 && text !== lastClip.current) {
          let r = cleanText(text, { strict: st.strict });
          if (hasShortLink(r) && st.expandShort && canExpand) {
            if (!quick) toast(tr('expanding'));
            r = await expandText(text, { strict: st.strict }, hop);
            // Beklerken başka bir şey kopyalandıysa veya uygulamadan çıkıldıysa panoya dokunma
            if ((await Clipboard.getStringAsync()) !== text) { if (quick) BackHandler.exitApp(); return; }
          }
          lastClip.current = r.expandFailed ? '' : r.text; // açılamadıysa bir dahaki sefere yeniden dene
          if (r.expandFailed) msg = tr('expandFailed');
          if (r.text !== text) {
            await Clipboard.setStringAsync(r.text);
            if (!r.expandFailed) msg = tr('linkCopied');
            linkRun.current++;
            setExpanding(false);
            setLinkIn(text);
            setLinkRes(localizeTextResult(r, langOf(st)));
            if (!quick) { setTab('links'); toast(msg); }
          } else if (r.expandFailed && !quick) toast(msg);
        }
      }
    } catch { msg = tr('copyFailed'); } finally { clipBusy.current = false; }
    if (quick) {
      ToastAndroid.show(msg, ToastAndroid.SHORT);
      BackHandler.exitApp();
    }
  }, [toast, addAssets]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    let quick = false;
    let focused = false;
    let timer = null;
    const isClip = (url) => /^izsiz:\/\/\/?clip\b/.test(url || '');
    // Pano ancak pencere odaklanınca okunabilir; kutucuğun adresi odaktan önce de sonra da gelebilir
    const go = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await loaded.current;
        if (!focused) return;
        const q = quick;
        quick = false;
        if (q || settingsRef.current.autoClip) cleanClip(q);
      }, 120);
    };
    Linking.getInitialURL().then((u) => { if (isClip(u)) quick = true; focused = AppState.currentState === 'active'; go(); });
    const subs = [
      Linking.addEventListener('url', ({ url }) => { if (isClip(url)) { quick = true; go(); } }),
      AppState.addEventListener('focus', () => { focused = true; go(); }),
      AppState.addEventListener('blur', () => { focused = false; }),
    ];
    return () => { clearTimeout(timer); subs.forEach((x) => x.remove()); };
  }, [cleanClip]);

  // ---------------------------------------------------------- eylemler

  const pickPhotos = async (target = addAssets) => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      quality: 1,
      exif: false,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
    });
    if (r.canceled) return;
    target(r.assets.map((a) => ({ uri: a.uri, name: a.fileName || nameFromUri(a.uri), size: a.fileSize, picked: true })));
  };

  const pickFiles = async (target = addAssets) => {
    const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
    if (r.canceled) return;
    target(r.assets.map((a) => ({ uri: a.uri, name: a.name, size: a.size })));
  };

  // Panoda link, görsel ya da dosya mı olduğunu kendisi anlar
  const pasteAny = async (target = addAssets) => {
    try {
      // Android: kopyalanan dosyanın kendisi okunur, meta verisi de görülür
      const files = await clipFiles();
      if (files.length) {
        target(files.map((f) => ({ uri: f.uri, name: f.name, size: f.size, pasted: true })));
        return;
      }
      if (!(await Clipboard.hasImageAsync())) {
        const text = await Clipboard.getStringAsync();
        if (!text.trim()) { toast(t('pasteEmpty')); return; }
        setTab('links');
        runLinkClean(text, { copy: true });
        return;
      }
      const img = await Clipboard.getImageAsync({ format: 'png' });
      if (!img) { toast(t('pasteEmpty')); return; }
      const f = uniqueFile(outDir(), `${lang === 'tr' ? 'pano' : 'clipboard'}-${Date.now()}.png`);
      f.create();
      await f.write(img.data.replace(/^data:[^,]*,/, ''), { encoding: 'base64' });
      target([{ uri: f.uri, name: `${lang === 'tr' ? 'pano' : 'clipboard'}.png`, size: f.size, pasted: true }]);
    } catch (e) {
      Alert.alert(t('error'), String((e && e.message) || e));
    }
  };

  const copyItem = async (it) => {
    if (await copyResults([it])) { onClip.current = [it.outUri]; toast(t('copied')); } else toast(t('copyFailed'));
  };

  const shareItem = async (it) => {
    try {
      await Sharing.shareAsync(it.outUri, { mimeType: MIME[it.type], dialogTitle: t('shareDialog') });
    } catch (e) {
      Alert.alert(t('shareFailed'), String(e.message || e));
    }
  };

  const saveToGallery = async (it) => {
    const perm = await MediaLibrary.requestPermissionsAsync(true);
    if (!perm.granted) { Alert.alert(t('permTitle'), t('permGallery')); return; }
    await MediaLibrary.saveToLibraryAsync(it.outUri);
    toast(t('savedGallery'));
  };

  const clearList = () => {
    setItems([]);
    try { for (const f of outDir().list()) if (!onClip.current.includes(f.uri)) f.delete(); } catch { /* yoksay */ }
  };

  // ---------------------------------------------------------- görünüm

  const done = items.filter((i) => i.status === 'ok').length;

  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={s.header}>
        <Text style={s.title}>{t('appName')}</Text>
        <Text style={s.subtitle}>{t('tagline')}</Text>
      </View>
      <View style={s.tabs}>
        {[['files', t('tabFiles')], ['inspect', t('tabInspect')], ['links', t('tabLinks')], ['settings', t('tabSettings')]].map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}>
            <Text style={[s.tabText, tab === k && s.tabTextOn]} numberOfLines={1}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        {tab === 'files' && (
          <>
            <View style={s.card}>
              <Text style={s.h}>{t('whatTitle')}</Text>
              <Text style={s.muted}>{t('whatDesc')}</Text>
              <View style={s.row}>
                <Btn s={s} primary label={t('pasteBtn')} onPress={() => pasteAny()} />
                <Btn s={s} label={t('pickPhotos')} onPress={() => pickPhotos()} />
                <Btn s={s} label={t('pickFiles')} onPress={() => pickFiles()} />
              </View>
              <Text style={s.hint}>{t('shareTip')}</Text>
            </View>

            {items.length > 0 && (
              <View style={s.listHead}>
                <Text style={s.muted}>{t('progress', done, items.length)}</Text>
                <Pressable onPress={clearList}><Text style={s.link}>{t('clearList')}</Text></Pressable>
              </View>
            )}
            {items.map((it) => <FileItem key={it.id} it={it} s={s} c={c} t={t} onShare={shareItem} onGallery={saveToGallery} onCopy={copyItem} onInspect={() => inspectAssets([it.asset])} />)}
          </>
        )}

        {tab === 'inspect' && (
          <>
            <View style={s.card}>
              <Text style={s.h}>{t('inspectTitle')}</Text>
              <Text style={s.muted}>{t('inspectDesc')}</Text>
              <View style={s.row}>
                <Btn s={s} primary label={t('pasteBtn')} onPress={() => pasteAny(inspectAssets)} />
                <Btn s={s} label={t('pickPhotos')} onPress={() => pickPhotos(inspectAssets)} />
                <Btn s={s} label={t('pickFiles')} onPress={() => pickFiles(inspectAssets)} />
              </View>
              {Platform.OS === 'android' && <Text style={s.hint}>{t('inspectAndroidNote')}</Text>}
            </View>

            {inspections.length > 0 && (
              <View style={s.listHead}>
                <Text style={s.muted}>{t('inspectCount', inspections.filter((x) => x.result).length)}</Text>
                <Pressable onPress={() => setInspections([])}><Text style={s.link}>{t('clearList')}</Text></Pressable>
              </View>
            )}
            {inspections.map((it) => (
              <InspectCard
                key={it.id} it={it} s={s} c={c} t={t}
                onCopy={(v) => { Clipboard.setStringAsync(v); toast(t('copied')); }}
                onClean={() => addAssets([it.asset])}
                onRemove={() => setInspections((list) => list.filter((x) => x.id !== it.id))}
              />
            ))}
          </>
        )}

        {tab === 'links' && (
          <>
            <View style={s.card}>
              <View style={s.rowBetween}>
                <Text style={s.h}>{t('linkOrText')}</Text>
                <Btn s={s} small primary label={t('pasteBtn')} onPress={() => pasteAny()} />
              </View>
              <TextInput
                style={s.input}
                multiline
                value={linkIn}
                onChangeText={(t) => runLinkClean(t)}
                placeholder="https://x.com/…/status/123?s=19&t=…"
                placeholderTextColor={c.muted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={s.rowBetween}>
                <Text style={s.h}>{t('cleanVersion')}</Text>
                <Btn s={s} small label={t('copy')} disabled={!linkRes} onPress={() => { Clipboard.setStringAsync(linkRes.text); toast(t('copied')); }} />
              </View>
              <Text selectable style={s.out}>{linkRes ? linkRes.text : t('outPlaceholder')}</Text>
              {linkRes && linkRes.links.map((l, i) => (
                <View key={i} style={{ gap: 6 }}>
                  <View style={s.tags}>
                    {l.site && <Text style={[s.tag, s.tagSite]}>{l.site}</Text>}
                    {l.removed.length
                      ? l.removed.map((k) => <Text key={k} style={s.tag}>{k}</Text>)
                      : <Text style={s.muted}>{t('noTracking')}</Text>}
                  </View>
                  {!expanding && l.warnings.map((w) => <Text key={w} style={s.warn}>{w}</Text>)}
                </View>
              ))}
              {expanding && <Text style={s.muted}>{t('expanding')}</Text>}
              {canExpand && !settings.expandShort && hasShortLink(linkRes) && <Text style={s.hint}>{t('expandHint')}</Text>}
              {linkRes && linkRes.invisibleRemoved > 0 && (
                <Text style={s.warn}>{t('invisibleRemoved', linkRes.invisibleRemoved)}</Text>
              )}
            </View>
            <View style={s.card}>
              <Text style={s.h}>{t('fastestTitle')}</Text>
              <Text style={s.muted}>{t('fastestDesc')}</Text>
            </View>
          </>
        )}

        {tab === 'settings' && (
          <>
            <View style={s.card}>
              {Platform.OS === 'android' && <Opt s={s} c={c} title={t('autoClip')} desc={t('autoClipDesc')} value={settings.autoClip} onChange={(v) => setSetting('autoClip', v)} />}
              {canExpand && <Opt s={s} c={c} title={t('expandShort')} desc={t('expandShortDesc')} value={settings.expandShort} onChange={(v) => setSetting('expandShort', v)} />}
              <Opt s={s} c={c} title={t('randomName')} desc={t('randomNameDesc')} value={settings.randomName} onChange={(v) => setSetting('randomName', v)} />
              <Opt s={s} c={c} title={t('keepOrientation')} desc={t('keepOrientationDesc')} value={settings.keepOrientation} onChange={(v) => setSetting('keepOrientation', v)} />
              <Opt s={s} c={c} title={t('keepColor')} desc={t('keepColorDesc')} value={settings.keepColorProfile} onChange={(v) => setSetting('keepColorProfile', v)} />
              <Opt s={s} c={c} title={t('strict')} desc={t('strictDesc')} value={settings.strict} onChange={(v) => setSetting('strict', v)} last />
            </View>
            <View style={s.card}>
              <Text style={s.h}>{t('languageTitle')}</Text>
              <View style={[s.tabs, { marginHorizontal: 0 }]}>
                {[['auto', t('languageAuto')], ['tr', 'Türkçe'], ['en', 'English']].map(([k, label]) => {
                  const on = (settings.lang || 'auto') === k;
                  return (
                    <Pressable key={k} onPress={() => setSetting('lang', k)} style={[s.tab, on && s.tabOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                      <Text style={[s.tabText, on && s.tabTextOn]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={s.card}>
              <Text style={s.h}>{t('offlineTitle')}</Text>
              <Text style={s.muted}>{t('offlineDesc')}</Text>
            </View>
          </>
        )}
      </ScrollView>

      <Animated.View pointerEvents="none" style={[s.toast, { opacity: toastAnim, transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
        <Text style={s.toastText}>{toastMsg}</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

function Btn({ s, label, onPress, primary, small, disabled }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.btn, primary && s.btnPrimary, small && s.btnSmall, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.75 }]}>
      <Text style={[s.btnText, primary && s.btnTextPrimary, small && { fontSize: 13 }]}>{label}</Text>
    </Pressable>
  );
}

function Opt({ s, c, title, desc, value, onChange, last }) {
  return (
    <View style={[s.opt, last && { borderBottomWidth: 0 }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.optTitle}>{title}</Text>
        <Text style={s.muted}>{desc}</Text>
      </View>
      <Switch value={!!value} onValueChange={onChange} trackColor={{ true: c.accent }} />
    </View>
  );
}

function FileItem({ it, s, c, t, onShare, onGallery, onCopy, onInspect }) {
  const [open, setOpen] = useState(false);
  const found = it.found || [];
  const isMedia = ['jpeg', 'png', 'webp', 'gif', 'heif', 'mp4'].includes(it.type);
  const isImage = isMedia && it.type !== 'mp4';
  let pill = { text: t('waiting'), style: s.pillWait };
  if (it.status === 'busy') pill = { text: t('cleaning'), style: s.pillWait };
  if (it.status === 'ok') pill = { text: t('cleaned'), style: s.pillOk };
  if (it.status === 'err') pill = { text: t('error'), style: s.pillErr };
  if (it.status === 'skip') pill = { text: t('unsupported'), style: s.pillSkip };

  return (
    <View style={s.item}>
      <Pressable onPress={() => it.status === 'ok' && setOpen(!open)} style={s.itemHead}>
        <Text style={s.badge}>{BADGE[it.type] || (it.name.split('.').pop() || '?').toUpperCase().slice(0, 5)}</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>{it.name}</Text>
          <Text style={s.sub} numberOfLines={2}>
            {it.status === 'ok'
              ? found.length ? t('foundN', found.length) : t('foundNone')
              : it.error || ''}
          </Text>
        </View>
        {it.status === 'busy' ? <ActivityIndicator color={c.accent} /> : <Text style={[s.pill, pill.style]}>{pill.text}</Text>}
      </Pressable>
      {it.status === 'ok' && (
        <View style={s.itemBody}>
          {open && (
            <>
              <Text style={s.sectionLabel}>{t('foundTitle')}</Text>
              {found.length === 0 && <Text style={s.muted}>{t('nothingReadable')}</Text>}
              {found.map((f, i) => (
                <Text key={i} style={s.foundRow}><Text style={s.foundLabel}>{f.label}: </Text><Text style={s.foundVal}>{f.value}</Text></Text>
              ))}
              <Text style={s.sectionLabel}>{t('removedTitle')}</Text>
              {it.removed.map((r) => <Text key={r} style={s.removed}>• {r}</Text>)}
              {it.warnings?.length > 0 && <Text style={s.warn}>{it.warnings.join(' ')}</Text>}
            </>
          )}
          <View style={s.row}>
            <Btn s={s} small primary label={t('shareSave')} onPress={() => onShare(it)} />
            {(isImage || Platform.OS === 'android') && <Btn s={s} small label={t('copy')} onPress={() => onCopy(it)} />}
            {isMedia && <Btn s={s} small label={t('saveGallery')} onPress={() => onGallery(it)} />}
            <Btn s={s} small label={open ? t('hide') : t('details')} onPress={() => setOpen(!open)} />
            <Btn s={s} small label={t('inspectOriginal')} onPress={onInspect} />
          </View>
        </View>
      )}
    </View>
  );
}

function InspectCard({ it, s, c, t, onCopy, onClean, onRemove }) {
  const [showTech, setShowTech] = useState(false);
  const r = it.result;
  const riskColor = { high: c.err, medium: c.warn, low: c.accent, none: c.ok };
  const riskSoft = { high: c.errSoft, medium: c.warnSoft, low: c.accentSoft, none: c.okSoft };
  let pill = { text: t('inspecting'), style: s.pillWait };
  if (r && !r.ok) pill = { text: r.type ? t('error') : t('unsupported'), style: r.type ? s.pillErr : s.pillSkip };
  if (r && r.ok) pill = { text: t(RISK_KEY[r.risk]), style: { backgroundColor: riskSoft[r.risk], color: riskColor[r.risk] } };
  const groups = r && r.ok ? r.groups.filter((g) => g.id !== 'tech') : [];
  const tech = r && r.ok ? r.groups.find((g) => g.id === 'tech') : null;
  const isImage = r && ['jpeg', 'png', 'webp', 'heif', 'mp4'].includes(r.type);
  const maybeRedacted = Platform.OS === 'android' && it.asset.picked && isImage && !groups.some((g) => g.id === 'location');

  const renderGroup = (g) => (
    <View key={g.id} style={s.igroup}>
      <View style={s.rowBetween}>
        <Text style={s.igroupTitle}>{g.title}</Text>
        {g.id !== 'tech' && <Text style={[s.dot, { color: riskColor[g.risk] }]}>● {t(RISK_KEY[g.risk])}</Text>}
      </View>
      <Text style={s.muted}>{g.hint}</Text>
      {g.items.map((x, i) => (
        <View key={i} style={[s.irow, g.id !== 'tech' && { borderLeftColor: riskColor[x.risk] || c.border }]}>
          <Text style={s.ilabel}>
            {x.label}
            {x.source ? <Text style={s.isource}>  {t('from', x.source)}</Text> : null}
          </Text>
          <Text selectable style={s.ivalue}>{x.value}</Text>
          {x.hint ? <Text style={s.ihint}>{x.hint}</Text> : null}
          {x.coords && (
            <View style={[s.row, { marginTop: 6 }]}>
              <Btn s={s} small label={t('openMap')} onPress={() => openMap(x.coords)} />
              <Btn s={s} small label={t('copyValue')} onPress={() => onCopy(x.value)} />
            </View>
          )}
        </View>
      ))}
    </View>
  );

  return (
    <View style={s.item}>
      <View style={s.itemHead}>
        <Text style={s.badge}>{BADGE[r && r.type] || (it.name.split('.').pop() || '?').toUpperCase().slice(0, 5)}</Text>
        <Text style={[s.name, { flex: 1 }]} numberOfLines={1}>{it.name}</Text>
        {!r ? <ActivityIndicator color={c.accent} /> : <Text style={[s.pill, pill.style]}>{pill.text}</Text>}
      </View>
      {r && (
        <View style={s.itemBody}>
          {!r.ok && <Text style={s.muted}>{r.error || ''}</Text>}
          {r.ok && (
            <>
              <Text style={[s.headline, { backgroundColor: riskSoft[r.risk], color: riskColor[r.risk] }]}>{r.headline}</Text>
              {maybeRedacted && <Text style={s.warn}>{t('pickerNoLocation')}</Text>}
              {groups.map(renderGroup)}
              {tech && (
                <>
                  <Pressable onPress={() => setShowTech(!showTech)} style={{ paddingVertical: 6 }}>
                    <Text style={s.link}>{showTech ? t('hideTech') : t('showTech', tech.items.length)}</Text>
                  </Pressable>
                  {showTech && renderGroup(tech)}
                </>
              )}
              {r.sections.length > 0 && (
                <>
                  <Text style={s.sectionLabel}>{t('sectionsTitle')}</Text>
                  <View style={s.tags}>
                    {r.sections.map((x) => <Text key={x} style={[s.tag, s.tagSite]}>{x}</Text>)}
                  </View>
                </>
              )}
              {r.warnings.length > 0 && <Text style={[s.warn, { marginTop: 6 }]}>{r.warnings.join(' ')}</Text>}
            </>
          )}
          <View style={[s.row, { marginTop: 8 }]}>
            {r.ok && <Btn s={s} small primary label={t('cleanThis')} onPress={onClean} />}
            <Btn s={s} small label={t('remove')} onPress={onRemove} />
          </View>
        </View>
      )}
    </View>
  );
}

// ------------------------------------------------------------ tema

const LIGHT = {
  bg: '#f4f7f6', surface: '#ffffff', surface2: '#eef3f2', border: '#dbe4e2', text: '#13201e', muted: '#5d6f6c',
  accent: '#0f7a6d', accentInk: '#ffffff', accentSoft: '#dff1ee', ok: '#18794e', okSoft: '#e1f4ea',
  warn: '#9a6100', warnSoft: '#fdf1dc', err: '#b42318', errSoft: '#fde7e5',
};
const DARK = {
  bg: '#0f1716', surface: '#162120', surface2: '#1c2928', border: '#2a3a38', text: '#e6efed', muted: '#93a7a3',
  accent: '#3cc3ae', accentInk: '#062521', accentSoft: '#153a35', ok: '#4fd08f', okSoft: '#143023',
  warn: '#f0b552', warnSoft: '#34290f', err: '#ff8a80', errSoft: '#3a1714',
};

const makeStyles = (c) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  title: { fontSize: 26, fontWeight: '800', color: c.text, letterSpacing: -0.5 },
  subtitle: { color: c.muted, fontSize: 13 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, backgroundColor: c.surface2, borderRadius: 10, padding: 3, gap: 2 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabOn: { backgroundColor: c.surface },
  tabText: { color: c.muted, fontWeight: '600' },
  tabTextOn: { color: c.text },
  body: { padding: 16, gap: 12, paddingBottom: 60 },
  card: { backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 14, gap: 10 },
  h: { fontSize: 15, fontWeight: '700', color: c.text },
  muted: { color: c.muted, fontSize: 13, lineHeight: 18 },
  hint: { color: c.muted, fontSize: 12, fontStyle: 'italic' },
  link: { color: c.accent, fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  btn: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10 },
  btnPrimary: { backgroundColor: c.accent, borderColor: c.accent },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 10 },
  btnText: { color: c.text, fontWeight: '700' },
  btnTextPrimary: { color: c.accentInk },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  item: { backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, overflow: 'hidden' },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  badge: { width: 52, textAlign: 'center', fontSize: 10, fontWeight: '800', color: c.muted, backgroundColor: c.surface2, paddingVertical: 4, borderRadius: 6, overflow: 'hidden' },
  name: { color: c.text, fontWeight: '600' },
  sub: { color: c.muted, fontSize: 12 },
  pill: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  pillWait: { backgroundColor: c.surface2, color: c.muted },
  pillOk: { backgroundColor: c.okSoft, color: c.ok },
  pillErr: { backgroundColor: c.errSoft, color: c.err },
  pillSkip: { backgroundColor: c.warnSoft, color: c.warn },
  itemBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 4 },
  sectionLabel: { color: c.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginTop: 6 },
  foundRow: { fontSize: 13 },
  foundLabel: { color: c.muted, fontWeight: '600' },
  foundVal: { color: c.err, fontWeight: '600' },
  removed: { color: c.text, fontSize: 13 },
  warn: { backgroundColor: c.warnSoft, color: c.warn, padding: 8, borderRadius: 8, fontSize: 12.5, overflow: 'hidden' },
  input: { minHeight: 90, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, color: c.text, borderRadius: 10, padding: 10, fontSize: 13, textAlignVertical: 'top', fontFamily: 'Menlo' },
  out: { backgroundColor: c.accentSoft, color: c.text, padding: 10, borderRadius: 10, fontSize: 13, overflow: 'hidden', fontFamily: 'Menlo' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  tag: { backgroundColor: c.errSoft, color: c.err, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, fontSize: 12, textDecorationLine: 'line-through', overflow: 'hidden' },
  tagSite: { backgroundColor: c.surface2, color: c.muted, textDecorationLine: 'none', fontWeight: '700' },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border },
  optTitle: { color: c.text, fontWeight: '700', marginBottom: 2 },
  headline: { padding: 10, borderRadius: 10, fontSize: 14, fontWeight: '700', lineHeight: 20, overflow: 'hidden' },
  igroup: { marginTop: 10, gap: 6 },
  igroupTitle: { color: c.text, fontSize: 15, fontWeight: '800' },
  dot: { fontSize: 12, fontWeight: '700' },
  irow: { backgroundColor: c.surface2, borderRadius: 10, padding: 10, borderLeftWidth: 4, borderLeftColor: c.border },
  ilabel: { color: c.muted, fontSize: 12, fontWeight: '700' },
  isource: { color: c.muted, fontSize: 11, fontWeight: '400', fontStyle: 'italic' },
  ivalue: { color: c.text, fontSize: 14, fontWeight: '600', marginTop: 2 },
  ihint: { color: c.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  toast: { position: 'absolute', bottom: 40, alignSelf: 'center', backgroundColor: c.text, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  toastText: { color: c.bg, fontWeight: '700' },
});
