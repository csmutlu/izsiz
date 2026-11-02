// Temizlemeden yalnızca inceleme: dosyada hangi bilgilerin olduğunu gruplar,
// her birinin ne kadar hassas olduğunu ve neden önemli olduğunu açıklar.
import { cleanFile } from './index.js';
import { localize } from './i18n.js';

export const GROUP_ORDER = ['location', 'person', 'device', 'time', 'content', 'software', 'other', 'tech'];
const RISK_RANK = { none: 0, low: 1, medium: 2, high: 3 };

// Rapor etiketi → [grup, hassasiyet]
const CLASSES = {
  'GPS konumu': ['location', 'high'],
  'Rakım': ['location', 'high'],
  'Çekim yönü': ['location', 'medium'],
  'Hız': ['location', 'medium'],
  'Şehir': ['location', 'high'],
  'Bölge': ['location', 'medium'],
  'Ülke': ['location', 'medium'],
  'Yer adı': ['location', 'high'],
  'Adres': ['location', 'high'],

  'Yazar': ['person', 'high'],
  'Sanatçı / Yazar': ['person', 'high'],
  'Sanatçı': ['person', 'medium'],
  'Kamera sahibi': ['person', 'high'],
  'Son değiştiren': ['person', 'high'],
  'Yorum yazarı': ['person', 'high'],
  'Yorum / değişiklik yazarı': ['person', 'high'],
  'İmzalayan': ['person', 'high'],
  'Açıklamayı yazan': ['person', 'high'],
  'E-posta': ['person', 'high'],
  'Telefon': ['person', 'high'],
  'Web sitesi': ['person', 'medium'],
  'İletişim': ['person', 'high'],
  'Telif hakkı': ['person', 'medium'],
  'Bilgisayar adı': ['person', 'high'],
  'Dosyanın bilgisayardaki yolu': ['person', 'high'],
  'Dosya adı / yolu': ['person', 'high'],
  'Şirket': ['person', 'medium'],
  'Yönetici': ['person', 'medium'],
  'Author': ['person', 'high'],
  'Copyright': ['person', 'medium'],

  'Cihaz seri numarası': ['device', 'high'],
  'Lens seri numarası': ['device', 'high'],
  'Kamera markası': ['device', 'medium'],
  'Kamera modeli': ['device', 'medium'],
  'Cihaz markası': ['device', 'medium'],
  'Cihaz modeli': ['device', 'medium'],
  'Lens markası': ['device', 'low'],
  'Lens modeli': ['device', 'low'],
  'Benzersiz görüntü kimliği': ['device', 'medium'],
  'Belge kimliği': ['device', 'medium'],

  'Çekim tarihi': ['time', 'medium'],
  'Dijitalleştirme tarihi': ['time', 'medium'],
  'Oluşturma tarihi': ['time', 'medium'],
  'Değiştirilme tarihi': ['time', 'medium'],
  'Değiştirilme zamanı': ['time', 'medium'],
  'GPS zamanı': ['time', 'medium'],
  'Saat dilimi': ['time', 'medium'],
  'Son yazdırma': ['time', 'medium'],
  'Toplam düzenleme süresi (dk)': ['time', 'low'],
  'Creation Time': ['time', 'medium'],

  'Görünmez karakter': ['content', 'high'],
  'Başlık': ['content', 'medium'],
  'Konu': ['content', 'medium'],
  'Açıklama': ['content', 'medium'],
  'Anahtar kelimeler': ['content', 'medium'],
  'Yorum': ['content', 'medium'],
  'Kullanıcı yorumu': ['content', 'medium'],
  'Kategori': ['content', 'low'],
  'Metin': ['content', 'medium'],
  'Title': ['content', 'medium'],
  'Description': ['content', 'medium'],
  'Comment': ['content', 'medium'],

  'Yazılım': ['software', 'low'],
  'Oluşturan uygulama': ['software', 'low'],
  'PDF üretici': ['software', 'low'],
  'Uygulama': ['software', 'low'],
  'Uygulama sürümü': ['software', 'low'],
  'Kodlayan yazılım': ['software', 'low'],
  'Kodlayan': ['software', 'low'],
  'Düzenleme geçmişi': ['software', 'medium'],
  'Şablon': ['software', 'medium'],
  'Bağlantı tabanı': ['software', 'medium'],
  'Software': ['software', 'low'],
};

const PREFIXES = ['Gömülü fotoğraf: ', 'İçerideki dosya: '];

const TEXT = {
  tr: {
    groups: {
      location: ['Konum', 'Dosyanın nerede oluşturulduğunu gösteren bilgiler.'],
      person: ['Kişi ve hesap', 'Sizi ya da kuruluşunuzu doğrudan tanıtan bilgiler.'],
      device: ['Cihaz', 'Dosyanın hangi cihazla oluşturulduğu. Seri numarası varsa yalnızca sizin cihazınıza aittir.'],
      time: ['Zaman', 'Ne zaman oluşturulduğu ve düzenlendiği. Günlük düzeninizi ele verebilir.'],
      content: ['Açıklama ve etiketler', 'Dosyaya eklenmiş başlık, yorum ve anahtar kelimeler.'],
      software: ['Yazılım', 'Dosyayı oluşturan ve düzenleyen programlar.'],
      other: ['Diğer alanlar', 'Dosyaya eklenmiş diğer özel bilgiler.'],
      tech: ['Teknik ayrıntılar', 'Kişisel değil; boyut, pozlama, süre gibi bilgiler. Temizlerken bunlar da silinir.'],
    },
    hints: {
      'Yazar': 'Dosyaya yazılmış ad. Çoğu zaman gerçek adınız ya da hesap adınızdır.',
      'Sanatçı / Yazar': 'Dosyaya yazılmış ad. Çoğu zaman gerçek adınız ya da hesap adınızdır.',
      'Yorum yazarı': 'Yorum bırakan kişinin adı.',
      'Yorum / değişiklik yazarı': 'Yorum veya değişiklik yapan kişinin adı.',
      'Şirket': 'Office’e kayıtlı kuruluş adı.',
      'Kamera markası': 'Telefonunuzun ya da kameranızın markası.',
      'Kamera modeli': 'Telefonunuzun ya da kameranızın tam modeli.',
      'Çekim tarihi': 'Fotoğrafın çekildiği tarih ve saat.',
      'Oluşturma tarihi': 'Dosyanın ilk oluşturulduğu tarih ve saat.',
      'Yazılım': 'Dosyayı oluşturan ya da son kaydeden program; bazen telefonun yazılım sürümü.',
      'GPS konumu': 'Çekildiği yerin koordinatları. Evde çekilmiş bir fotoğraf ev adresinizi metrelerle ele verir.',
      'Rakım': 'Deniz seviyesinden yükseklik. Binada kaçıncı katta olduğunuzu tahmin ettirebilir.',
      'Çekim yönü': 'Kameranın baktığı yön. Konumla birlikte tam olarak nereyi çektiğinizi gösterir.',
      'Hız': 'Çekim anında ne kadar hızlı hareket ettiğiniz.',
      'Şehir': 'Dosyaya yazılmış yer adı.',
      'Yer adı': 'Dosyaya yazılmış yer adı.',
      'Adres': 'Dosyaya yazılmış adres bilgisi.',
      'Kamera sahibi': 'Cihazda kayıtlı sahip adı.',
      'Bilgisayar adı': 'Dosyayı işleyen bilgisayarın adı. Çoğu zaman kullanıcı adınızı içerir.',
      'Dosyanın bilgisayardaki yolu': 'Dosyanın kaydedildiği klasör. Yol genellikle kullanıcı adınızı içerir (ör. C:\\Users\\ad).',
      'Dosya adı / yolu': 'Bilgisayarınızdaki klasör yolu. Kullanıcı adınızı içerebilir.',
      'Son değiştiren': 'Dosyayı en son kaydeden hesabın adı.',
      'E-posta': 'İletişim bilginiz.',
      'Telefon': 'İletişim bilginiz.',
      'Cihaz seri numarası': 'Cihazınızın seri numarası. Aynı cihazla çekilmiş bütün dosyaları birbirine bağlar.',
      'Lens seri numarası': 'Lensinize özel numara. Fotoğrafları size bağlayabilir.',
      'Benzersiz görüntü kimliği': 'Dosyanın kopyalarını ve düzenlenmiş hallerini birbirine bağlayan kimlik.',
      'Belge kimliği': 'Dosyanın kopyalarını ve düzenlenmiş hallerini birbirine bağlayan kimlik.',
      'Saat dilimi': 'Hangi ülkede ya da bölgede olduğunuzu gösterir.',
      'GPS zamanı': 'Uydudan alınan kesin çekim zamanı.',
      'Görünmez karakter': 'Gözle görünmeyen işaretler. Metni kimin kopyaladığını tespit etmek için kullanılabilir.',
      'Düzenleme geçmişi': 'Dosyayı açıp kaydeden programların listesi.',
      'Toplam düzenleme süresi (dk)': 'Belge üzerinde toplam kaç dakika çalışıldığı.',
    },
    reveals: {
      location: 'nerede oluşturulduğunu',
      person: 'kim olduğunuzu',
      device: 'hangi cihazla oluşturulduğunu',
      time: 'ne zaman oluşturulduğunu',
    },
    headline: (parts) => `Bu dosya ${join(parts, 've')} ele veriyor.`,
    extras: 'Bu dosyada kişisel olabilecek ek bilgiler var.',
    nothing: 'Okunabilir kişisel bilgi bulunamadı.',
    present: 'Mevcut (içeriği okunamadı)',
  },
  en: {
    groups: {
      location: ['Location', 'Details that show where the file was made.'],
      person: ['People and accounts', 'Details that identify you or your organization directly.'],
      device: ['Device', 'Which device made the file. A serial number is unique to your device.'],
      time: ['Time', 'When the file was made and edited. Can reveal your daily routine.'],
      content: ['Descriptions and tags', 'Titles, comments and keywords attached to the file.'],
      software: ['Software', 'Programs that created or edited the file.'],
      other: ['Other fields', 'Other custom details attached to the file.'],
      tech: ['Technical details', 'Not personal: size, exposure, duration and so on. These are removed when cleaning too.'],
    },
    hints: {
      'Yazar': 'A name written into the file. Often your real name or account name.',
      'Sanatçı / Yazar': 'A name written into the file. Often your real name or account name.',
      'Yorum yazarı': 'The name of whoever left a comment.',
      'Yorum / değişiklik yazarı': 'The name of whoever commented or made a tracked change.',
      'Şirket': 'The organization name registered in Office.',
      'Kamera markası': 'The brand of your phone or camera.',
      'Kamera modeli': 'The exact model of your phone or camera.',
      'Çekim tarihi': 'The date and time the photo was taken.',
      'Oluşturma tarihi': 'The date and time the file was first created.',
      'Yazılım': 'The program that created or last saved the file; sometimes your phone’s software version.',
      'GPS konumu': 'Coordinates of where it was taken. A photo taken at home pins your address to within a few meters.',
      'Rakım': 'Height above sea level. Can hint at which floor you were on.',
      'Çekim yönü': 'The direction the camera was facing. Combined with location, it shows exactly what you photographed.',
      'Hız': 'How fast you were moving when it was taken.',
      'Şehir': 'A place name written into the file.',
      'Yer adı': 'A place name written into the file.',
      'Adres': 'An address written into the file.',
      'Kamera sahibi': 'The owner name stored on the device.',
      'Bilgisayar adı': 'The name of the computer that processed the file. Often includes your username.',
      'Dosyanın bilgisayardaki yolu': 'The folder the file was saved in. It usually contains your username (e.g. C:\\Users\\name).',
      'Dosya adı / yolu': 'A folder path from your computer. May contain your username.',
      'Son değiştiren': 'The account that last saved the file.',
      'E-posta': 'Your contact details.',
      'Telefon': 'Your contact details.',
      'Cihaz seri numarası': 'Your device’s serial number. It links every file made with the same device.',
      'Lens seri numarası': 'A number unique to your lens. It can tie photos back to you.',
      'Benzersiz görüntü kimliği': 'An ID that links copies and edited versions of the file together.',
      'Belge kimliği': 'An ID that links copies and edited versions of the file together.',
      'Saat dilimi': 'Shows which country or region you were in.',
      'GPS zamanı': 'The exact capture time from satellites.',
      'Görünmez karakter': 'Hidden marks you can’t see. They can be used to tell who copied the text.',
      'Düzenleme geçmişi': 'Programs that opened and saved the file.',
      'Toplam düzenleme süresi (dk)': 'How many minutes in total were spent editing the document.',
    },
    reveals: {
      location: 'where it was made',
      person: 'who you are',
      device: 'which device made it',
      time: 'when it was made',
    },
    headline: (parts) => `This file reveals ${join(parts, 'and')}.`,
    extras: 'This file carries extra details that may be personal.',
    nothing: 'No readable personal data found.',
    present: 'Present (content not readable)',
  },
};

function join(parts, and) {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`;
}

function parseCoords(value) {
  const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(value);
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/**
 * Dosyayı değiştirmeden inceler.
 * @returns {Promise<{ok, type, error?, risk, headline, groups, sections, warnings}>}
 */
export async function inspectFile(bytes, name, { lang = 'tr' } = {}) {
  const T = TEXT[lang] || TEXT.en;
  const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  // Temizleyici bazı biçimlerde yerinde çalışır; orijinal baytlara dokunulmasın
  const r = await cleanFile(src.slice(), name, { keepOrientation: false, keepColorProfile: false });
  if (!r.ok) return { ok: false, type: r.type, error: localize(r.error, lang) };

  const groups = new Map();
  const add = (group, item) => {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
  };

  for (const f of r.found) {
    let label = f.label, source = '';
    for (const p of PREFIXES) {
      if (label.startsWith(p)) { source = localize(p.slice(0, -2), lang); label = label.slice(p.length); }
    }
    const [group, risk] = CLASSES[label] || ['other', 'medium'];
    const value = f.value === 'var' ? T.present : localize(f.value, lang);
    add(group, {
      label: localize(label, lang),
      value,
      risk,
      hint: T.hints[label] || '',
      source,
      coords: label === 'GPS konumu' ? parseCoords(f.value) : null,
    });
  }
  for (const f of r.info || []) {
    let label = f.label, source = '';
    for (const p of PREFIXES) {
      if (label.startsWith(p)) { source = localize(p.slice(0, -2), lang); label = label.slice(p.length); }
    }
    if (source) continue; // gömülü dosyaların teknik ayrıntıları gürültü
    add('tech', { label: localize(label, lang), value: f.value, risk: 'none', hint: '', source: '', coords: null });
  }

  const out = GROUP_ORDER.filter((g) => groups.has(g)).map((id) => {
    const items = groups.get(id).sort((a, b) => RISK_RANK[b.risk] - RISK_RANK[a.risk]);
    const risk = items.reduce((m, i) => (RISK_RANK[i.risk] > RISK_RANK[m] ? i.risk : m), 'none');
    const [title, hint] = T.groups[id];
    return { id, title, hint, risk, items };
  });

  const risk = out.reduce((m, g) => (RISK_RANK[g.risk] > RISK_RANK[m] ? g.risk : m), 'none');
  const reveals = ['location', 'person', 'device', 'time']
    .filter((g) => out.some((x) => x.id === g && RISK_RANK[x.risk] >= RISK_RANK.medium))
    .map((g) => T.reveals[g]);
  const personal = out.some((g) => g.id !== 'tech');
  const headline = reveals.length ? T.headline(reveals) : personal ? T.extras : T.nothing;

  const sections = r.removed
    .filter((s) => !s.startsWith('Dosya sistemi bilgileri'))
    .map((s) => localize(s, lang));

  return {
    ok: true,
    type: r.type,
    risk,
    headline,
    groups: out,
    sections,
    warnings: r.warnings.map((w) => localize(w, lang)),
  };
}
