# İzsiz

[English](README.md)

İzsiz, dosyalardaki meta verileri ve paylaştığın linklerdeki takip kodlarını siler. Çevrimdışı çalışır: macOS, Windows ve Android/iOS.

## Neden

Fotoğraflar çekildikleri yerin GPS koordinatını ve kameranın seri numarasını taşır. Word dosyası yazarın adını, şirketi, bazen de kaydedildiği klasörün yolunu tutar; bu yolda genelde kullanıcı adın da vardır. X'ten ya da Instagram'dan kopyalanan linklerin sonundaki `?s=19&t=...` ve `?igsh=...` gibi kodlar linki senin hesabına bağlar.

Bunları temizleyen araçların çoğu web sitesi, yani gizli tutmak istediğin dosyayı önce bir sunucuya yüklemen gerekiyor. İzsiz her şeyi cihazında yapar. Hiçbir dosya bir yere yüklenmez. İnternete çıkan tek özellik kısa linkleri açmak, o da sen açana kadar kapalı.

## Neler silinir

| Tür | Silinenler |
|---|---|
| JPG, PNG, WebP, GIF | EXIF (GPS, kamera marka/model, seri no, tarih, yazılım), XMP, IPTC, yorumlar, küçük resimler, görüntü sonuna gizlenmiş veriler |
| HEIC / AVIF | EXIF ve XMP |
| PDF | Yazar, başlık, oluşturan program, tarihler, XMP, belge kimliği, eski kayıt sürümleri, yorum yazarları, imza bilgileri, içteki fotoğrafların EXIF'i |
| DOCX / XLSX / PPTX | Yazar, son değiştiren, şirket, yönetici, düzenleme süresi, özel özellikler, değişiklik izleme ve yorum yazarları, hesap kimlikleri, dosyanın kaydedildiği klasör yolu, içteki fotoğrafların EXIF'i |
| ODT / ODS / ODP | Yazar, uygulama, tarihler, yorum yazarları |
| MP4 / MOV | GPS, cihaz modeli, yazılım, oluşturma tarihleri |
| MP3 | ID3v1/v2 ve APE etiketleri |
| SVG | Meta veri, yorumlar, Inkscape belge adı ve dışa aktarma yolu |
| TXT, CSV, MD... | Kopyalanan metni izlemek için kullanılabilen görünmez karakterler |
| ZIP | İçteki fotoğraf ve videolar temizlenir, dosya tarihleri sıfırlanır |

Orijinal dosyaya dokunulmaz. Temiz kopya `3f9a0c7be41d2856.jpg` gibi rastgele bir adla, yepyeni bir dosya olarak kaydedilir (ayarlardan `ad_temiz.uzantı` biçimine geçebilirsin). Bu yüzden oluşturma tarihi, "nereden indirildi" bilgisi ve etiketler gibi dosya sistemi bilgileri de taşınmaz.

Fotoğrafın yön bilgisi varsayılan olarak korunur, böylece fotoğraf yan dönmez. Ayarlardan kapatabilirsin.

### Linkler

X/Twitter, Instagram, TikTok, YouTube (`si`), Spotify, Threads, Reddit, Facebook, LinkedIn ve diğerlerinde takip kodları silinir. Geri kalan her yerde bilinen yüzlerce parametre (`utm_*`, `fbclid`, `gclid`, e-posta, reklam ve satış ortaklığı kodları) gider; alışveriş siteleri ve arama motorları için ayrı kurallar var. Amazon linkleri `/dp/KOD` haline gelir. Google, Bing, Facebook, Outlook Safe Links ve satış ortaklığı ağlarının yönlendirme linkleri açılır. İmzalı linklere ve giriş linklerine dokunulmaz, değişince bozulurlar.

```
https://x.com/kullanici/status/1234567890?s=19&t=AbCdEf  ->  https://x.com/kullanici/status/1234567890
https://www.instagram.com/reel/C8xyz/?igsh=MWQ1ZGUx      ->  https://www.instagram.com/reel/C8xyz/
```

`vt.tiktok.com`, `t.co`, `bit.ly`, `pin.it`, `maps.app.goo.gl` gibi kısa linklerde kod adresin kendisindedir ve nereye gittiğini yalnızca o site bilir. İzsiz normalde bunlar için uyarı verir. Ayarlardan **Kısa linkleri aç**'ı açarsan (macOS, Windows, Android) asıl adresi kısa linkin sitesine sorar ve onu temizler:

- İstek gizli sekmedeki gibi çerezsiz ve hesapsız gider, hiçbir şey saklanmaz.
- Son kısa linkte durur, linkin gösterdiği sayfaya bağlanmaz.
- Site yine de IP adresini ve hangi linkin açıldığını görür.
- Bazı siteler adresi yalnızca giriş yapanlara gösterir. O zaman link olduğu gibi kalır ve İzsiz bunu söyler.

## İndir

Son sürüm [Releases](https://github.com/csmutlu/izsiz/releases) sayfasında:

- **macOS (Apple Silicon):** `Izsiz-<sürüm>-mac-arm64.dmg`
- **Windows 10/11 (x64):** `Izsiz-<sürüm>-windows-x64.exe`. Tek dosya, kurulum yok. Windows 10'da WebView2 gerekir, çoğu bilgisayarda zaten var.
- **Android:** `Izsiz-<sürüm>-android.apk`. `-arm64` olan daha küçüktür, son yılların telefonlarında çalışır.
- **Chrome, Brave, Edge:** `Izsiz-<sürüm>-extension.zip`. Zip'i aç, `chrome://extensions` sayfasında Geliştirici modunu aç, "Paketlenmemiş öğe yükle" deyip klasörü seç.

Paketler ücretli sertifikayla imzalı olmadığı için ilk açılışta bir adım daha gerekiyor:

- **macOS:** Uygulamaya sağ tık → Aç → Aç.
- **Windows:** "Windows bilgisayarınızı korudu" → Ek bilgi → Yine de çalıştır.
- **Android:** Sorulduğunda tarayıcıdan veya dosya yöneticisinden yüklemeye izin ver.

## Özellikler

**Silmeden incele**

İki uygulamada da bir İncele sekmesi var. Dosyayı yalnızca okur ve içinde ne olduğunu ele verdiği şeye göre gruplayıp gösterir: konum (haritada açma bağlantısıyla), kim olduğun (yazar, sahip, iletişim bilgileri), hangi cihazla çekildiği (marka, model, seri numaraları, bilgisayar adı), ne zaman ve hangi yazılımla oluşturulduğu. Her alanın yanında neden önemli olduğuna dair kısa bir not var. Dosyaya hiçbir şey yazılmaz, hiçbir şey silinmez. İstersen oradan Temizle'ye basarsın.

Android'de uygulama içinden seçilen fotoğrafların konumu sistem tarafından zaten gizlenir. Gerçek konumu görmek için İncele sekmesini açıp fotoğrafı galeriden İzsiz'e paylaş.

**Masaüstü (Tauri)**
- Küçük ve hızlı: yaklaşık 4 MB, anında açılır. İçine tarayıcı gömmek yerine sistemin kendi web görünümünü kullanır.
- Dosya veya klasörleri sürükleyip bırak.
- **Panodan yapıştır:** Düğmeye ya da ⌘V / Ctrl+V'ye bas; link mi, görsel mi, dosya mı kopyaladığını kendisi anlar. Temizi doğrudan panoya geri konur, istediğin yere yapıştırman yeterli. Kaydet'e basmadıkça diske dosya kaydedilmez. Temizlenen görsellerde ayrıca "Görseli kopyala" düğmesi var.
- **Pano izleme:** Kopyaladığın her link anında temizlenir. macOS'ta kopyalanan görsellerin meta verisi de silinir; Finder'dan kopyalanan dosyalara dokunulmaz. Pencereyi kapatsan da tepside çalışmaya devam eder. macOS ilk seferde diğer uygulamalardan yapıştırma izni sorar.
- **Sağ tık menüsü:** Ayarlar'dan açınca Finder'da (Hızlı Eylemler) ve Windows Gezgini'nde ("Diğer seçenekleri göster") "İzsiz ile temizle" çıkar.
- **Sıkı mod:** JPG/PNG/WebP görüntüler ham piksellerden yeniden çizilir. Böylece kodlamaya gizlenmiş izler de gider.

**Telefon**
- Fotoğraf, video veya dosya seç ya da Panodan yapıştır'a dokun; link mi, görsel mi, dosya mı kopyaladığını kendisi anlar, temizini panoya geri koyar.
- **Panoyu otomatik temizleme (Android):** Uygulamayı açınca kopyaladığın link ya da görsel temizlenir. Android arka planda panoyu okumaya izin vermez; bu yüzden hızlı ayarlara eklenen "Panoyu temizle" kutucuğu da var, tek dokunuşla temizler.
- **Paylaş menüsü:** Instagram/X/TikTok'ta bir gönderiyi İzsiz'e paylaş, temiz link panoya kopyalanır. Galeriden bir fotoğraf paylaşırsan temiz kopyası çıkar.
- Galeriye kaydet ya da temiz dosyayı paylaş.

**Tarayıcı eklentisi (Chrome, Brave, Edge)**
- Linkleri kopyalarken temizler: sitelerin "Linki kopyala" düğmeleri, seçili metin ve sağ tık → Bağlantı adresini kopyala.
- Bir siteye yapıştırdığın görselin meta verisini, görsel siteye ulaşmadan siler.
- Simgesine tıklayıp Panodan yapıştır'a bas: kopyaladığın link, görsel ya da dosya temizlenir. Temiz link ve görsel panoya geri konur; tarayıcılar diğer dosyalarda buna izin vermediği için onları indirirsin. Görsel, PDF ve diğer dosyaları sürüklemek için sekmede aç.
- Yalnızca kopyalarken, yapıştırırken ya da sen açınca çalışır. İnternete bağlanmaz, iki izin ister: ayarları saklamak ve Panodan yapıştır düğmesi için panoyu okumak. Panoyu yalnızca o düğmeye basınca okur.

İki uygulama da Türkçe ve İngilizce. Varsayılan olarak sistem dilini kullanır, ayarlardan değiştirilebilir.

## Klasörler

```
core/     temizleme motoru; saf JavaScript, iki uygulama da bunu kullanır
desktop/  Tauri (Rust + sistemin web görünümü), macOS ve Windows
mobile/   Expo, Android ve iOS
extension/  tarayıcı eklentisi, aynı motoru kullanır
```

## Derleme

Node 20 veya üstü gerekli. Testler örnek görüntüleri üretip kontrol etmek için Python 3 ve Pillow da ister (`pip install pillow`).

```bash
cd core && npm install && npm test
```

Node'un yanında Rust da gerekir ([rustup](https://rustup.rs)).

```bash
cd desktop && npm install && npm run dev
npm run dist:mac
```

Windows sürümü Windows'ta `npx tauri build` ile, Mac'ten ise [cargo-xwin](https://github.com/rust-cross/cargo-xwin) ve `lld` ile (`npm run dist:win`) derlenir. Temizleme motoru pencerenin içinde çalışır; Rust tarafı yalnızca dosya, pano, tepsi ve sağ tık menüsü işlerini yapar.

Eklenti için aşağıdakini çalıştır, sonra `chrome://extensions` sayfasında Geliştirici modunu açıp "Paketlenmemiş öğe yükle" ile `extension/dist` klasörünü seç:

```bash
cd extension && npm install && npm run build
```

```bash
cd mobile && npm install
npx expo run:android
```

Android sürüm derlemesi:

```bash
cd mobile
IZSIZ_RELEASE=1 npx expo prebuild --platform android
cd android && IZSIZ_RELEASE=1 ./gradlew assembleRelease
```

İnternet izni hiç olmasın istersen `IZSIZ_RELEASE` yerine `IZSIZ_OFFLINE=1` kullan. "Kısa linkleri aç" ayarı o derlemede görünmez.

## Sınırlar

- Şifreli PDF'ler ve şifreli arşivler atlanır.
- ZIP içindeki PDF ve Office dosyaları temizlenmez, onları ayrıca temizle.
- Dijital imzalı bir PDF temizlenince imzası geçersiz olur. İmza meta veriyi de kapsadığı için bu kaçınılmaz.
- Meta veri işin bir kısmı. Fotoğrafın içeriği yine de nerede olduğunu ele verebilir.

## Lisans

[MIT](LICENSE)
