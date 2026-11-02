// XMP (Adobe) ve IPTC (Photoshop APP13) bloklarından okunabilir bilgileri çıkarır.
// Yalnızca rapor ve inceleme içindir; temizlerken bu bloklar tamamen atılır.
import { strFromU8 } from 'fflate';
import { be16, be32, startsWith } from './util.js';

const XMP_PROPS = [
  ['dc:creator', 'Yazar'],
  ['dc:rights', 'Telif hakkı'],
  ['xmpRights:Owner', 'Telif hakkı'],
  ['dc:title', 'Başlık'],
  ['dc:description', 'Açıklama'],
  ['dc:subject', 'Anahtar kelimeler'],
  ['photoshop:Headline', 'Başlık'],
  ['photoshop:Credit', 'Yazar'],
  ['photoshop:CaptionWriter', 'Açıklamayı yazan'],
  ['xmp:CreatorTool', 'Oluşturan uygulama'],
  ['xmp:CreateDate', 'Oluşturma tarihi'],
  ['xmp:ModifyDate', 'Değiştirilme tarihi'],
  ['photoshop:DateCreated', 'Çekim tarihi'],
  ['exif:DateTimeOriginal', 'Çekim tarihi'],
  ['tiff:Make', 'Kamera markası'],
  ['tiff:Model', 'Kamera modeli'],
  ['aux:SerialNumber', 'Cihaz seri numarası'],
  ['exifEX:BodySerialNumber', 'Cihaz seri numarası'],
  ['exifEX:CameraOwnerName', 'Kamera sahibi'],
  ['aux:OwnerName', 'Kamera sahibi'],
  ['aux:Lens', 'Lens modeli'],
  ['exifEX:LensModel', 'Lens modeli'],
  ['photoshop:City', 'Şehir'],
  ['photoshop:State', 'Bölge'],
  ['photoshop:Country', 'Ülke'],
  ['Iptc4xmpCore:Location', 'Yer adı'],
  ['Iptc4xmpCore:CiEmailWork', 'E-posta'],
  ['Iptc4xmpCore:CiTelWork', 'Telefon'],
  ['Iptc4xmpCore:CiAdrExtadr', 'Adres'],
  ['Iptc4xmpCore:CiAdrCity', 'Şehir'],
  ['Iptc4xmpCore:CiUrlWork', 'Web sitesi'],
  ['xmpMM:DocumentID', 'Belge kimliği'],
  ['xmpMM:OriginalDocumentID', 'Belge kimliği'],
];

const unescapeXml = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&');

function readProp(xml, prop) {
  const esc = prop.replace(':', '\\:');
  const attr = new RegExp(`\\s${esc}="([^"]*)"`).exec(xml);
  if (attr) return [unescapeXml(attr[1])];
  const el = new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc}>`).exec(xml);
  if (!el) return [];
  const items = [...el[1].matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/g)].map((m) => m[1]);
  return (items.length ? items : [el[1]])
    .map((v) => unescapeXml(v.replace(/<[^>]+>/g, '')).trim())
    .filter(Boolean);
}

// XMP'deki GPS biçimi: "41,1.2345N" veya "41,1,14N"
function xmpCoord(v) {
  const m = /^(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?([NSEW])$/i.exec(v.trim());
  if (!m) return null;
  const n = Number(m[1]) + Number(m[2]) / 60 + Number(m[3] || 0) / 3600;
  return /[SW]/i.test(m[4]) ? -n : n;
}

export function readXmp(xml) {
  const fields = [];
  const push = (label, value) => {
    if (value && !fields.some((f) => f.label === label && f.value === value)) fields.push({ label, value });
  };
  for (const [prop, label] of XMP_PROPS) {
    const values = readProp(xml, prop);
    if (values.length) push(label, values.join(', '));
  }
  const lat = readProp(xml, 'exif:GPSLatitude')[0], lon = readProp(xml, 'exif:GPSLongitude')[0];
  if (lat && lon) {
    const a = xmpCoord(lat), o = xmpCoord(lon);
    if (a != null && o != null) push('GPS konumu', `${a.toFixed(5)}, ${o.toFixed(5)}`);
  }
  // Düzenleme geçmişi: dosyayı hangi programların açıp kaydettiği
  const agents = [...xml.matchAll(/stEvt:softwareAgent(?:="([^"]*)"|>([^<]*)<)/g)].map((m) => unescapeXml(m[1] || m[2]).trim());
  if (agents.length) push('Düzenleme geçmişi', [...new Set(agents)].join(', '));
  return fields;
}

export function addXmpToReport(report, xml) {
  for (const f of readXmp(xml)) report.addFound(f.label, f.value);
}

export function xmpFromBytes(b) {
  try { return strFromU8(b); } catch { return ''; }
}

const IPTC_TAGS = {
  5: 'Başlık',
  25: 'Anahtar kelimeler',
  55: 'Oluşturma tarihi',
  80: 'Yazar',
  90: 'Şehir',
  92: 'Yer adı',
  95: 'Bölge',
  101: 'Ülke',
  116: 'Telif hakkı',
  118: 'İletişim',
  120: 'Açıklama',
  122: 'Açıklamayı yazan',
};

// JPEG APP13 yükü: "Photoshop 3.0\0" + 8BIM kaynakları; 0x0404 kaynağı IPTC verisidir.
export function readIptc(payload) {
  const fields = [];
  if (!startsWith(payload, 'Photoshop 3.0')) return fields;
  let p = 14;
  const values = {};
  while (p + 12 <= payload.length && startsWith(payload, '8BIM', p)) {
    const id = be16(payload, p + 4);
    const nameLen = payload[p + 6];
    let q = p + 7 + nameLen;
    if ((nameLen + 1) % 2) q++;
    const size = be32(payload, q);
    const data = payload.subarray(q + 4, Math.min(payload.length, q + 4 + size));
    if (id === 0x0404) {
      let i = 0;
      while (i + 5 <= data.length && data[i] === 0x1c) {
        const record = data[i + 1], tag = data[i + 2], len = be16(data, i + 3);
        if (len & 0x8000) break; // uzun biçim (pratikte kullanılmıyor)
        const v = data.subarray(i + 5, i + 5 + len);
        i += 5 + len;
        if (record !== 2 || !IPTC_TAGS[tag]) continue;
        let text = '';
        try { text = strFromU8(v); } catch { text = String.fromCharCode(...v); }
        text = text.replace(/\0+$/, '').trim();
        if (tag === 55) text = text.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
        if (text) (values[tag] = values[tag] || []).push(text);
      }
    }
    p = q + 4 + size + (size % 2);
  }
  for (const [tag, list] of Object.entries(values)) fields.push({ label: IPTC_TAGS[tag], value: [...new Set(list)].join(', ') });
  return fields;
}
