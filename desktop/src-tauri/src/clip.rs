// Pano: metin, kopyalanan dosyalar ve görseller.
// macOS'ta görselin kaynak verisi (JPEG/HEIC) doğrudan okunur, böylece içindeki meta veri de görülüp temizlenir.
use std::path::{Path, PathBuf};

fn board() -> Result<arboard::Clipboard, String> {
    arboard::Clipboard::new().map_err(|e| e.to_string())
}

pub fn read_text() -> String {
    board().ok().and_then(|mut b| b.get_text().ok()).unwrap_or_default()
}

pub fn write_text(text: &str) -> Result<(), String> {
    board()?.set_text(text.to_owned()).map_err(|e| e.to_string())
}

pub fn file_paths() -> Vec<PathBuf> {
    board()
        .ok()
        .and_then(|mut b| b.get().file_list().ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.exists())
        .collect()
}

/// Pano her değiştiğinde artan sayaç. İçeriği okumaz, bu yüzden sürekli sormak bedavaya yakındır.
pub fn seq() -> i64 {
    #[cfg(target_os = "macos")]
    {
        objc2::rc::autoreleasepool(|_| objc2_app_kit::NSPasteboard::generalPasteboard().changeCount() as i64)
    }
    #[cfg(windows)]
    {
        #[link(name = "user32")]
        extern "system" {
            fn GetClipboardSequenceNumber() -> u32;
        }
        unsafe { GetClipboardSequenceNumber() as i64 }
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        -1
    }
}

/// macOS arkadaki uygulamaları uyutur (App Nap); izleme açıkken bunu engeller, bilgisayarın uyumasını engellemez.
#[derive(Default)]
pub struct StayAwake {
    #[cfg(target_os = "macos")]
    token: Option<objc2::rc::Retained<objc2::runtime::ProtocolObject<dyn objc2::runtime::NSObjectProtocol>>>,
}

impl StayAwake {
    #[cfg(target_os = "macos")]
    pub fn set(&mut self, on: bool) {
        use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};
        if on == self.token.is_some() {
            return;
        }
        let info = NSProcessInfo::processInfo();
        match self.token.take() {
            Some(t) => unsafe { info.endActivity(&t) },
            None => {
                let why = NSString::from_str("Clipboard watching");
                self.token = Some(info.beginActivityWithOptions_reason(NSActivityOptions::UserInitiatedAllowingIdleSystemSleep, &why));
            }
        }
    }

    #[cfg(not(target_os = "macos"))]
    pub fn set(&mut self, _on: bool) {}
}

/// Kopyalanan görselin kaynak verisi. Dosya kopyalarına ve parola yöneticisi verilerine dokunulmaz.
/// Windows panosu görseli meta verisiz bitmap olarak tuttuğu için orada yapılacak iş yoktur.
#[cfg(target_os = "macos")]
pub fn watched_image() -> Option<(Vec<u8>, &'static str)> {
    let types = objc2_app_kit::NSPasteboard::generalPasteboard().types()?;
    let skip = types.iter().any(|t| {
        let t = t.to_string();
        t == "public.file-url" || t == "org.nspasteboard.ConcealedType"
    });
    if skip { None } else { raw_image() }
}

#[cfg(not(target_os = "macos"))]
pub fn watched_image() -> Option<(Vec<u8>, &'static str)> {
    None
}

/// Panoda metin dışında bir şey (görsel veya dosya) var mı
pub fn has_non_text() -> bool {
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::NSPasteboard;
        let pb = NSPasteboard::generalPasteboard();
        if let Some(types) = pb.types() {
            return types.iter().any(|t| {
                let t = t.to_string();
                t == "public.file-url" || t == "public.tiff" || t == "public.png" || t == "public.jpeg"
            });
        }
        false
    }
    #[cfg(not(target_os = "macos"))]
    {
        let Ok(mut b) = board() else { return false };
        b.get().file_list().map(|l| !l.is_empty()).unwrap_or(false) || b.get_image().is_ok()
    }
}

#[cfg(target_os = "macos")]
fn raw_image() -> Option<(Vec<u8>, &'static str)> {
    use objc2_app_kit::NSPasteboard;
    use objc2_foundation::NSString;
    let pb = NSPasteboard::generalPasteboard();
    for (ty, ext) in [("public.heic", "heic"), ("public.jpeg", "jpg"), ("public.png", "png")] {
        if let Some(data) = pb.dataForType(&NSString::from_str(ty)) {
            let v = data.to_vec();
            if v.len() > 16 {
                return Some((v, ext));
            }
        }
    }
    None
}

#[cfg(not(target_os = "macos"))]
fn raw_image() -> Option<(Vec<u8>, &'static str)> {
    None
}

fn encode_png(img: &arboard::ImageData) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut out, img.width as u32, img.height as u32);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut w = enc.write_header().ok()?;
        w.write_image_data(&img.bytes).ok()?;
    }
    Some(out)
}

/// Panodaki görselin baytları ve uzantısı
pub fn image() -> Option<(Vec<u8>, &'static str)> {
    if let Some(r) = raw_image() {
        return Some(r);
    }
    let img = board().ok()?.get_image().ok()?;
    encode_png(&img).map(|v| (v, "png"))
}

/// Temiz görseli panoya koy (macOS: dosyanın kendisi + TIFF, böylece her uygulamaya yapıştırılır)
#[cfg(target_os = "macos")]
pub fn copy_image_file(path: &Path) -> bool {
    let Ok(bytes) = std::fs::read(path) else { return false };
    let ext = path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    put_image(&bytes, &ext, None).is_some()
}

/// Görseli panoya yazar ve yeni sayacı döndürür. `expected` verilirse ve pano o arada değiştiyse dokunmaz.
#[cfg(target_os = "macos")]
pub fn put_image(bytes: &[u8], ext: &str, expected: Option<i64>) -> Option<i64> {
    use objc2::AllocAnyThread;
    use objc2_app_kit::{NSImage, NSPasteboard, NSPasteboardTypeTIFF};
    use objc2_foundation::{NSArray, NSData, NSString};
    let data = NSData::with_bytes(bytes);
    let tiff = NSImage::initWithData(NSImage::alloc(), &data)?.TIFFRepresentation()?;
    let raw_type = match ext {
        "jpg" | "jpeg" => Some("public.jpeg"),
        "png" => Some("public.png"),
        "heic" | "heif" => Some("public.heic"),
        _ => None,
    };
    let pb = NSPasteboard::generalPasteboard();
    if expected.is_some_and(|e| e != pb.changeCount() as i64) {
        return None;
    }
    let tiff_type = unsafe { NSPasteboardTypeTIFF };
    let mut types = vec![NSString::from_str(&tiff_type.to_string())];
    if let Some(t) = raw_type {
        types.insert(0, NSString::from_str(t));
    }
    unsafe { pb.declareTypes_owner(&NSArray::from_retained_slice(&types), None) };
    if let Some(t) = raw_type {
        pb.setData_forType(Some(&data), &NSString::from_str(t));
    }
    pb.setData_forType(Some(&tiff), tiff_type).then(|| pb.changeCount() as i64)
}

#[cfg(not(target_os = "macos"))]
pub fn put_image(_bytes: &[u8], _ext: &str, _expected: Option<i64>) -> Option<i64> {
    None
}

#[cfg(not(target_os = "macos"))]
pub fn copy_image_file(_path: &Path) -> bool {
    false // Windows'ta görsel arayüzde çözülüp set_rgba ile konur
}

pub fn set_rgba(width: usize, height: usize, bytes: Vec<u8>) -> Result<(), String> {
    let img = arboard::ImageData { width, height, bytes: bytes.into() };
    board()?.set_image(img).map_err(|e| e.to_string())
}

pub fn set_files(paths: &[PathBuf]) -> Result<(), String> {
    board()?.set().file_list(paths).map_err(|e| e.to_string())
}
