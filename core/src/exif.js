// EXIF (TIFF) bloğundan kullanıcıya gösterilecek bilgileri okur.
// Yalnızca rapor ve inceleme içindir; temizleme EXIF'i tamamen atarak yapılır.

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

const IFD0_TAGS = {
  0x010e: 'Açıklama',
  0x010f: 'Kamera markası',
  0x0110: 'Kamera modeli',
  0x0131: 'Yazılım',
  0x0132: 'Değiştirilme tarihi',
  0x013b: 'Sanatçı / Yazar',
  0x013c: 'Bilgisayar adı',
  0x8298: 'Telif hakkı',
};
// Windows Gezgini'nin "Ayrıntılar" sekmesine yazdığı UTF-16 alanlar
const XP_TAGS = {
  0x9c9b: 'Başlık',
  0x9c9c: 'Yorum',
  0x9c9d: 'Yazar',
  0x9c9e: 'Anahtar kelimeler',
  0x9c9f: 'Konu',
};
const EXIF_TAGS = {
  0x9003: 'Çekim tarihi',
  0x9004: 'Dijitalleştirme tarihi',
  0x9011: 'Saat dilimi',
  0xa420: 'Benzersiz görüntü kimliği',
  0xa430: 'Kamera sahibi',
  0xa431: 'Cihaz seri numarası',
  0xa433: 'Lens markası',
  0xa434: 'Lens modeli',
  0xa435: 'Lens seri numarası',
};
const DATE_TAGS = new Set([0x0132, 0x9003, 0x9004]);

const fmtDate = (s) => s.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
const round = (n, d = 1) => String(Math.round(n * 10 ** d) / 10 ** d);

export function readExif(b, tiffStart, end = b.length) {
  const result = { orientation: 1, fields: [], info: [] };
  if (tiffStart + 8 > end) return result;
  const le = b[tiffStart] === 0x49;
  const r16 = (o) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
  const r32 = (o) =>
    le
      ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + ((b[o + 3] << 24) >>> 0)
      : ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];

  const entries = (ifdOffset) => {
    const list = [];
    const p = tiffStart + ifdOffset;
    if (ifdOffset <= 0 || p + 2 > end) return list;
    const n = r16(p);
    for (let i = 0; i < n && i < 500; i++) {
      const e = p + 2 + i * 12;
      if (e + 12 > end) break;
      const tag = r16(e), type = r16(e + 2), count = r32(e + 4);
      const size = (TYPE_SIZE[type] || 1) * count;
      const pos = size > 4 ? tiffStart + r32(e + 8) : e + 8;
      if (pos + Math.min(size, 4) > end) continue;
      list.push({ tag, type, count, pos, size });
    }
    return list;
  };
  const str = (en) => {
    let s = '';
    for (let i = 0; i < en.count && en.pos + i < end; i++) {
      const c = b[en.pos + i];
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.trim();
  };
  const rational = (o) => {
    const d = r32(o + 4);
    return d ? r32(o) / d : 0;
  };
  const push = (label, value) => value && result.fields.push({ label, value });
  const info = (label, value) => value && result.info.push({ label, value });
  const short = (en) => (en.type === 3 ? r16(en.pos) : r32(en.pos));
  const utf16 = (en, little) => {
    let s = '';
    for (let i = 0; i + 1 < en.size && en.pos + i + 1 < end; i += 2) {
      const c = little ? b[en.pos + i] | (b[en.pos + i + 1] << 8) : (b[en.pos + i] << 8) | b[en.pos + i + 1];
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.trim();
  };
  // UserComment: ilk 8 bayt karakter kümesini söyler ("ASCII\0\0\0", "UNICODE\0")
  const userComment = (en) => {
    if (en.size <= 8) return '';
    const head = String.fromCharCode(...b.subarray(en.pos, en.pos + 8)).replace(/\0+$/, '');
    const body = { ...en, pos: en.pos + 8, size: en.size - 8, count: en.size - 8 };
    const text = head === 'UNICODE' ? utf16(body, le) : str(body);
    return text.replace(/[\0\s]+$/, '');
  };

  try {
    let exifPtr = 0, gpsPtr = 0;
    for (const en of entries(r32(tiffStart + 4))) {
      if (en.tag === 0x0112) result.orientation = r16(en.pos);
      else if (en.tag === 0x8769) exifPtr = r32(en.pos);
      else if (en.tag === 0x8825) gpsPtr = r32(en.pos);
      else if (IFD0_TAGS[en.tag] && en.type === 2) push(IFD0_TAGS[en.tag], DATE_TAGS.has(en.tag) ? fmtDate(str(en)) : str(en));
      else if (XP_TAGS[en.tag] && en.type === 1) push(XP_TAGS[en.tag], utf16(en, true));
    }
    let w = 0, h = 0;
    for (const en of entries(exifPtr)) {
      if (EXIF_TAGS[en.tag] && en.type === 2) push(EXIF_TAGS[en.tag], DATE_TAGS.has(en.tag) ? fmtDate(str(en)) : str(en));
      else if (en.tag === 0x9286) push('Kullanıcı yorumu', userComment(en));
      else if (en.tag === 0x829a && en.type === 5) {
        const t = rational(en.pos);
        if (t > 0) info('Pozlama süresi', t < 1 ? `1/${Math.round(1 / t)} s` : `${round(t)} s`);
      } else if (en.tag === 0x829d && en.type === 5) info('Diyafram', `f/${round(rational(en.pos))}`);
      else if (en.tag === 0x8827 && en.type === 3) info('ISO', String(r16(en.pos)));
      else if (en.tag === 0x920a && en.type === 5) info('Odak uzaklığı', `${round(rational(en.pos))} mm`);
      else if (en.tag === 0xa405 && en.type === 3) info('35 mm eşdeğeri', `${r16(en.pos)} mm`);
      else if (en.tag === 0xa002) w = short(en);
      else if (en.tag === 0xa003) h = short(en);
    }
    if (w && h) info('Boyut', `${w} × ${h}`);
    if (gpsPtr) {
      const g = {};
      for (const en of entries(gpsPtr)) g[en.tag] = en;
      const ref = (n) => (g[n] ? String.fromCharCode(b[g[n].pos]) : '');
      if (g[2] && g[4] && g[2].pos + 24 <= end && g[4].pos + 24 <= end) {
        const dms = (en) => rational(en.pos) + rational(en.pos + 8) / 60 + rational(en.pos + 16) / 3600;
        let lat = dms(g[2]), lon = dms(g[4]);
        if (ref(1) === 'S') lat = -lat;
        if (ref(3) === 'W') lon = -lon;
        if (lat || lon) push('GPS konumu', `${lat.toFixed(5)}, ${lon.toFixed(5)}`);
        else push('GPS konumu', 'var');
      } else if (Object.keys(g).length) {
        push('GPS konumu', 'var');
      }
      if (g[6] && g[6].type === 5) {
        const alt = rational(g[6].pos) * (g[5] && b[g[5].pos] === 1 ? -1 : 1);
        push('Rakım', `${Math.round(alt)} m`);
      }
      if (g[17] && g[17].type === 5) push('Çekim yönü', `${Math.round(rational(g[17].pos))}°`);
      if (g[13] && g[13].type === 5) {
        const unit = { K: 'km/h', M: 'mph', N: 'knot' }[ref(12)] || 'km/h';
        const v = rational(g[13].pos);
        if (v > 0) push('Hız', `${round(v)} ${unit}`);
      }
      if (g[29] && g[29].type === 2) {
        let t = fmtDate(str(g[29]));
        if (g[7] && g[7].type === 5 && g[7].pos + 24 <= end) {
          const p2 = (n) => String(Math.floor(n)).padStart(2, '0');
          t += ` ${p2(rational(g[7].pos))}:${p2(rational(g[7].pos + 8))}:${p2(rational(g[7].pos + 16))} UTC`;
        }
        push('GPS zamanı', t);
      }
    }
  } catch {
    // Bozuk EXIF: özet çıkarılamadı, yine de blok silinecek.
  }
  return result;
}

export function addExifToReport(report, info) {
  for (const f of info.fields) report.addFound(f.label, f.value);
  for (const f of info.info || []) report.addInfo(f.label, f.value);
}

// Yalnızca yön (Orientation) etiketi içeren en küçük EXIF APP1 yükü.
export function minimalExifPayload(orientation) {
  return new Uint8Array([
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // TIFF başlığı (little endian)
    0x01, 0x00, // 1 kayıt
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation & 0xff, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // sonraki IFD yok
  ]);
}
