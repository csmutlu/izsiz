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
    use objc2::AllocAnyThread;
    use objc2_app_kit::{NSImage, NSPasteboard, NSPasteboardTypeTIFF};
    use objc2_foundation::{NSArray, NSData, NSString};
    let Ok(bytes) = std::fs::read(path) else { return false };
    let Some(img) = NSImage::initWithContentsOfFile(NSImage::alloc(), &NSString::from_str(&path.to_string_lossy())) else {
        return false;
    };
    let Some(tiff) = img.TIFFRepresentation() else { return false };
    let ext = path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let raw_type = match ext.as_str() {
        "jpg" | "jpeg" => Some("public.jpeg"),
        "png" => Some("public.png"),
        "heic" | "heif" => Some("public.heic"),
        _ => None,
    };
    let pb = NSPasteboard::generalPasteboard();
    let tiff_type = unsafe { NSPasteboardTypeTIFF };
    let mut types = vec![NSString::from_str(&tiff_type.to_string())];
    if let Some(t) = raw_type {
        types.insert(0, NSString::from_str(t));
    }
    unsafe { pb.declareTypes_owner(&NSArray::from_retained_slice(&types), None) };
    if let Some(t) = raw_type {
        pb.setData_forType(Some(&NSData::with_bytes(&bytes)), &NSString::from_str(t));
    }
    pb.setData_forType(Some(&tiff), tiff_type)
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
