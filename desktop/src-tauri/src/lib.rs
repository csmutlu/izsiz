// İzsiz masaüstü. Temizleme motoru (core/) arayüzde çalışır; burada yalnızca dosya, pano, tepsi ve
// sağ tık menüsü gibi işletim sistemi işleri var. Uygulama ağa bağlanmaz; tek istisna, kullanıcı
// "Kısa linkleri aç" ayarını açtıysa kısa linkin nereye gittiğini sormaktır (expand_hop).
mod clip;
mod contextmenu;

use serde::Serialize;
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

const MAX_SIZE: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Default)]
struct AppState {
    settings: Mutex<Map<String, Value>>,
    pending: Mutex<Vec<String>>,
    ready: AtomicBool,
    quitting: AtomicBool,
}

// ------------------------------------------------------------ ayarlar

fn defaults() -> Map<String, Value> {
    let v = json!({
        "outDir": "", "randomName": true, "keepOrientation": true, "keepColorProfile": false,
        "strict": false, "clipboardWatch": false, "expandShort": false, "lang": "auto", "nameV": 1
    });
    v.as_object().cloned().unwrap_or_default()
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("settings.json"))
}

fn load_settings(app: &AppHandle) -> Map<String, Value> {
    let mut s = defaults();
    // Önce kendi dosyamız, yoksa Electron sürümünün bıraktığı ayarlar
    let old = app.path().data_dir().ok().map(|d| d.join("Izsiz").join("settings.json"));
    for p in [settings_path(app), old].into_iter().flatten() {
        if let Ok(Value::Object(saved)) = std::fs::read_to_string(&p).map(|t| serde_json::from_str(&t).unwrap_or(Value::Null)) {
            s.extend(saved);
            break;
        }
    }
    if s.get("nameV").is_none_or(|v| v.is_null()) {
        s.insert("randomName".into(), Value::Bool(true));
        s.insert("nameV".into(), json!(1));
    }
    s
}

fn save_settings(app: &AppHandle, s: &Map<String, Value>) {
    if let Some(p) = settings_path(app) {
        if let Some(d) = p.parent() {
            let _ = std::fs::create_dir_all(d);
        }
        let _ = std::fs::write(p, serde_json::to_string_pretty(s).unwrap_or_default());
    }
}

fn lang_of(s: &Map<String, Value>) -> &'static str {
    match s.get("lang").and_then(|v| v.as_str()) {
        Some("tr") => "tr",
        Some("en") => "en",
        _ => {
            let loc = sys_locale::get_locale().unwrap_or_default().to_lowercase();
            if loc.starts_with("tr") { "tr" } else { "en" }
        }
    }
}

fn flag(s: &Map<String, Value>, k: &str) -> bool {
    s.get(k).and_then(|v| v.as_bool()).unwrap_or(false)
}

fn public_settings(s: &Map<String, Value>) -> Value {
    let mut p = s.clone();
    p.insert("uiLang".into(), json!(lang_of(s)));
    p.insert("platform".into(), json!(if cfg!(target_os = "macos") { "darwin" } else if cfg!(windows) { "win32" } else { "linux" }));
    Value::Object(p)
}

#[tauri::command]
fn settings_get(state: State<AppState>) -> Value {
    public_settings(&state.settings.lock().unwrap())
}

#[tauri::command]
fn settings_set(app: AppHandle, state: State<AppState>, patch: Map<String, Value>) -> Value {
    apply_settings(&app, &state, patch)
}

fn apply_settings(app: &AppHandle, state: &AppState, patch: Map<String, Value>) -> Value {
    let lang_changed = patch.contains_key("lang");
    let pub_s = {
        let mut s = state.settings.lock().unwrap();
        s.extend(patch);
        save_settings(app, &s);
        public_settings(&s)
    };
    if lang_changed && contextmenu::installed() {
        contextmenu::install(pub_s["uiLang"].as_str().unwrap_or("en")); // menü adı da yeni dilde olsun
    }
    update_tray(app);
    let _ = app.emit("settings", pub_s.clone());
    pub_s
}

// ------------------------------------------------------------ dosyalar

#[derive(Serialize)]
struct FileEntry {
    path: String,
    name: String,
    size: u64,
}

fn expand_into(paths: &[PathBuf], exts: &[String], out: &mut Vec<FileEntry>, depth: u32) {
    for p in paths {
        let Ok(meta) = std::fs::metadata(p) else { continue };
        let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        if meta.is_dir() {
            if depth > 8 || name.starts_with('.') {
                continue;
            }
            let Ok(rd) = std::fs::read_dir(p) else { continue };
            let mut children: Vec<PathBuf> = rd
                .flatten()
                .map(|e| e.path())
                .filter(|c| !c.file_name().map(|n| n.to_string_lossy().starts_with('.')).unwrap_or(true))
                .collect();
            children.sort();
            expand_into(&children, exts, out, depth + 1);
        } else if meta.is_file() {
            let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
            if depth > 0 && !exts.contains(&ext) {
                continue; // klasör içindeki desteklenmeyenleri atla
            }
            out.push(FileEntry { path: p.to_string_lossy().into_owned(), name, size: meta.len() });
        }
    }
}

#[tauri::command]
fn expand(paths: Vec<String>, exts: Vec<String>) -> Vec<FileEntry> {
    let mut out = Vec::new();
    expand_into(&paths.iter().map(PathBuf::from).collect::<Vec<_>>(), &exts, &mut out, 0);
    out
}

#[tauri::command]
fn read_file(path: String) -> Result<tauri::ipc::Response, String> {
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > MAX_SIZE {
        return Err("too-big".into());
    }
    std::fs::read(&path).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}

fn paste_dir() -> PathBuf {
    std::env::temp_dir().join("izsiz-pano")
}

/// Yapıştırılanların temiz kopyaları: kullanıcı "Kaydet" demedikçe yalnızca burada ve panoda durur
fn clean_dir() -> PathBuf {
    std::env::temp_dir().join("izsiz-temiz")
}

/// Bir günden eski temiz kopyaları siler. Daha yenileri hâlâ panoda olabilir.
fn purge_clean_dir() {
    let Ok(rd) = std::fs::read_dir(clean_dir()) else { return };
    for e in rd.flatten() {
        let age = e.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
        if age.is_some_and(|a| a.as_secs() > 24 * 3600) {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

fn unique_path(p: PathBuf) -> PathBuf {
    if !p.exists() {
        return p;
    }
    let stem = p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let ext = p.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let dir = p.parent().map(Path::to_path_buf).unwrap_or_default();
    (2..).map(|i| dir.join(format!("{stem} ({i}){ext}"))).find(|c| !c.exists()).unwrap()
}

fn header(req: &tauri::ipc::Request, key: &str) -> String {
    req.headers()
        .get(key)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| urlencoding::decode(v).ok())
        .map(|v| v.into_owned())
        .unwrap_or_default()
}

fn chosen_dir(state: &State<AppState>) -> Option<PathBuf> {
    let s = state.settings.lock().unwrap();
    let dir = PathBuf::from(s.get("outDir").and_then(|v| v.as_str()).unwrap_or(""));
    dir.is_dir().then_some(dir)
}

/// Yapıştırılan bir dosyanın temiz kopyasını kalıcı yere koyar: seçilen klasör, yoksa İndirilenler
#[tauri::command]
fn save_clean(app: AppHandle, state: State<AppState>, path: String) -> Result<String, String> {
    let src = PathBuf::from(path);
    if src.parent() != Some(clean_dir().as_path()) {
        return Err("bad path".into());
    }
    let dir = match chosen_dir(&state) {
        Some(d) => d,
        None => app.path().download_dir().map_err(|e| e.to_string())?,
    };
    let target = unique_path(dir.join(src.file_name().ok_or("bad name")?));
    std::fs::copy(&src, &target).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().into_owned())
}

/// Temiz dosyayı yeni dosya olarak yazar: seçilen klasöre, yoksa orijinalin yanına
/// (panodan yapıştırılanlar geçici klasöre). Orijinalin tarihleri ve etiketleri taşınmaz.
#[tauri::command]
fn write_output(state: State<AppState>, request: tauri::ipc::Request) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else { return Err("bad body".into()) };
    let src = PathBuf::from(header(&request, "x-src"));
    let name = header(&request, "x-name");
    let name = Path::new(&name).file_name().ok_or("bad name")?.to_owned();
    let dir = if header(&request, "x-pasted") == "1" {
        std::fs::create_dir_all(clean_dir()).map_err(|e| e.to_string())?;
        clean_dir()
    } else if let Some(d) = chosen_dir(&state) {
        d
    } else {
        src.parent().map(Path::to_path_buf).ok_or("bad path")?
    };
    let target = unique_path(dir.join(name));
    use std::io::Write;
    let mut f = std::fs::OpenOptions::new().write(true).create_new(true).open(&target).map_err(|e| e.to_string())?;
    f.write_all(data).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().into_owned())
}

// ------------------------------------------------------------ pano

#[tauri::command]
fn clip_read_text() -> String {
    clip::read_text()
}

#[tauri::command]
fn clip_write_text(text: String) -> Result<(), String> {
    clip::write_text(&text)
}

#[tauri::command]
fn clip_has_non_text() -> bool {
    clip::has_non_text()
}

/// Pano izleme: yalnızca değişim sayacına bakar, yeni bir şey kopyalanınca arayüze haber verir.
fn watch_clipboard(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last: Option<i64> = None;
        let mut awake = clip::StayAwake::default();
        loop {
            std::thread::sleep(std::time::Duration::from_millis(400));
            let on = flag(&app.state::<AppState>().settings.lock().unwrap(), "clipboardWatch");
            awake.set(on);
            if !on {
                last = None;
                continue;
            }
            let now = clip::seq();
            match last {
                None => last = Some(now), // izleme açılmadan önce kopyalanana dokunma
                Some(l) if l != now => {
                    // Kopyalayan uygulama panoyu önce boşaltıp sonra doldurur; bitmesini bekle
                    std::thread::sleep(std::time::Duration::from_millis(60));
                    let now = clip::seq();
                    last = Some(now);
                    let _ = app.emit("clip-changed", now);
                }
                _ => {}
            }
        }
    });
}

/// Kopyalanan görselin baytları; görsel yoksa boş
#[tauri::command]
fn clip_watched_image() -> tauri::ipc::Response {
    tauri::ipc::Response::new(clip::watched_image().map(|(b, _)| b).unwrap_or_default())
}

/// Temiz görseli panoya geri koyar; kullanıcı o arada başka bir şey kopyaladıysa null döner
#[tauri::command]
fn clip_replace_image(request: tauri::ipc::Request) -> Result<Option<i64>, String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else { return Err("bad body".into()) };
    let seq: i64 = header(&request, "x-seq").parse().map_err(|_| "bad seq")?;
    Ok(clip::put_image(data, &header(&request, "x-ext"), Some(seq)))
}

#[derive(Serialize)]
struct Pasted {
    paths: Vec<String>,
    image: bool,
    text: String,
    seq: i64,
}

/// Panoda ne varsa: dosyalar (Finder/Gezgin'de "Kopyala"), görsel (ekran görüntüsü, tarayıcıdan kopyalanan resim) veya metin
#[tauri::command]
fn clip_paste(state: State<AppState>) -> Result<Pasted, String> {
    let seq = clip::seq();
    let files = clip::file_paths();
    if !files.is_empty() {
        return Ok(Pasted { paths: files.iter().map(|p| p.to_string_lossy().into_owned()).collect(), image: false, text: String::new(), seq });
    }
    // Excel gibi uygulamalar metnin yanına resmini de koyar: metin esas alınır. Yalnız bir adres varsa o, görselin kaynağıdır.
    let text = clip::read_text();
    let found = if text.trim().is_empty() || is_single_url(&text) { clip::image() } else { None };
    let Some((data, ext)) = found else { return Ok(Pasted { paths: vec![], image: false, text, seq }) };
    let dir = paste_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let base = if lang_of(&state.settings.lock().unwrap()) == "tr" { "pano" } else { "clipboard" };
    let p = unique_path(dir.join(format!("{base}.{ext}")));
    std::fs::write(&p, data).map_err(|e| e.to_string())?;
    Ok(Pasted { paths: vec![p.to_string_lossy().into_owned()], image: true, text: String::new(), seq })
}

fn is_single_url(s: &str) -> bool {
    let s = s.trim();
    (s.starts_with("https://") || s.starts_with("http://")) && !s.contains(char::is_whitespace)
}

/// Temiz dosyayı panoya koyar. "image" / "file" ya da arayüzün görseli çözüp göndermesi gerekiyorsa "rgba".
#[tauri::command]
fn clip_copy_file(path: String, image: bool) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if image {
        if clip::copy_image_file(&p) {
            return Ok("image".into());
        }
        if cfg!(not(target_os = "macos")) {
            return Ok("rgba".into());
        }
    }
    clip::set_files(&[p])?;
    Ok("file".into())
}

#[tauri::command]
fn clip_copy_files(paths: Vec<String>) -> Result<(), String> {
    clip::set_files(&paths.iter().map(PathBuf::from).collect::<Vec<_>>())
}

#[tauri::command]
fn clip_seq() -> i64 {
    clip::seq()
}

#[tauri::command]
fn clip_set_rgba(request: tauri::ipc::Request) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else { return Err("bad body".into()) };
    let w: usize = header(&request, "x-width").parse().map_err(|_| "bad width")?;
    let h: usize = header(&request, "x-height").parse().map_err(|_| "bad height")?;
    if data.len() != w * h * 4 {
        return Err("bad size".into());
    }
    clip::set_rgba(w, h, data.clone())
}

// ------------------------------------------------------------ kısa linkler

#[derive(Serialize)]
struct Hop {
    status: u16,
    location: String,
    body: String,
}

/// Kısa linkin nereye gittiğini sorar. Çerez, oturum veya kimlik gönderilmez ve saklanmaz; her istek yeni
/// bir bağlantıdır. Yönlendirme izlenmez, yani asıl siteye bağlanılmaz. Ayar kapalıysa hiçbir şey yapmaz.
#[tauri::command(async)]
fn expand_hop(state: State<AppState>, url: String) -> Result<Hop, String> {
    if !flag(&state.settings.lock().unwrap(), "expandShort") {
        return Err("off".into());
    }
    fetch_hop(&url)
}

fn fetch_hop(url: &str) -> Result<Hop, String> {
    if !url.starts_with("https://") {
        return Err("bad url".into());
    }
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(true)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .http_status_as_error(false)
        .max_idle_connections(0)
        .timeout_global(Some(std::time::Duration::from_secs(8)))
        .user_agent("Mozilla/5.0")
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .provider(ureq::tls::TlsProvider::NativeTls)
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        )
        .build()
        .into();
    let mut res = agent.get(url).header("Accept", "text/html").call().map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let location = res.headers().get("location").map(|v| String::from_utf8_lossy(v.as_bytes()).into_owned()).unwrap_or_default();
    let mut body = String::new();
    if status == 200 {
        use std::io::Read;
        let mut buf = Vec::new();
        let _ = res.body_mut().as_reader().take(512 * 1024).read_to_end(&mut buf);
        body = String::from_utf8_lossy(&buf).into_owned();
    }
    Ok(Hop { status, location, body })
}

#[cfg(test)]
mod tests {
    // Gerçek ağ ister: IZSIZ_URL=... cargo test -- --ignored --nocapture
    #[test]
    #[ignore]
    fn hop() {
        let r = super::fetch_hop(&std::env::var("IZSIZ_URL").unwrap()).unwrap();
        println!("{} {} {}", r.status, r.location, r.body.len());
    }
}

// ------------------------------------------------------------ sağ tık menüsü

#[tauri::command]
fn contextmenu_status() -> bool {
    contextmenu::installed()
}

#[tauri::command]
fn contextmenu_set(state: State<AppState>, on: bool) -> bool {
    if on {
        contextmenu::install(lang_of(&state.settings.lock().unwrap()));
    } else {
        contextmenu::remove();
    }
    contextmenu::installed()
}

// ------------------------------------------------------------ dışarıdan gelen dosyalar (sağ tık, "Birlikte aç")

fn paths_from_args(args: &[String]) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|a| !a.is_empty() && !a.starts_with('-'))
        .filter(|a| Path::new(a).exists())
        .cloned()
        .collect()
}

fn deliver_paths(app: &AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    let state = app.state::<AppState>();
    if state.ready.load(Ordering::SeqCst) {
        let _ = app.emit("external-paths", paths);
        show_window(app);
    } else {
        state.pending.lock().unwrap().extend(paths);
    }
}

#[tauri::command]
fn renderer_ready(state: State<AppState>) -> Vec<String> {
    state.ready.store(true, Ordering::SeqCst);
    std::mem::take(&mut *state.pending.lock().unwrap())
}

#[tauri::command]
fn dev_log(msg: String) {
    if cfg!(debug_assertions) {
        println!("[izsiz] {msg}");
    }
}

// ------------------------------------------------------------ pencere ve tepsi

fn show_window(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn create_window(app: &AppHandle) -> tauri::Result<()> {
    let tr = lang_of(&app.state::<AppState>().settings.lock().unwrap()) == "tr";
    let b = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title(if tr { "İzsiz" } else { "Izsiz" })
        .inner_size(980.0, 720.0)
        .min_inner_size(720.0, 540.0)
        // Pencere gizliyken de pano temizliği çalışsın
        .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
        .background_color(tauri::window::Color(0x0f, 0x17, 0x16, 0xff))
        // Uygulama içinde başka sayfaya gidilmez; haritalar yalnızca varsayılan tarayıcıda açılır
        .on_navigation(|url| {
            matches!(url.scheme(), "tauri" | "asset")
                || url.host_str() == Some("tauri.localhost")
                || (cfg!(debug_assertions) && matches!(url.host_str(), Some("localhost" | "127.0.0.1")))
        });
    #[cfg(target_os = "macos")]
    let b = b.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
    // Geliştirme: IZSIZ_JS ile sayfa yüklenince arayüzde kod çalıştır (test için)
    let b = b.on_page_load(|w, p| {
        if cfg!(debug_assertions) && matches!(p.event(), tauri::webview::PageLoadEvent::Finished) {
            if let Ok(js) = std::env::var("IZSIZ_JS") {
                let _ = w.eval(&format!("setTimeout(() => {{ {js} }}, 800)"));
            }
        }
    });
    b.build()?;
    Ok(())
}

const TRAY: &[(&str, [&str; 4])] = &[
    ("tr", ["İzsiz’i aç", "Panoyu otomatik temizle", "Çık", "İzsiz — pano izleniyor"]),
    ("en", ["Open Izsiz", "Auto-clean clipboard", "Quit", "Izsiz — watching clipboard"]),
];

fn tray_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let (lang, watching) = {
        let s = app.state::<AppState>().settings.lock().unwrap().clone();
        (lang_of(&s), flag(&s, "clipboardWatch"))
    };
    let m = TRAY.iter().find(|(l, _)| *l == lang).map(|(_, m)| m).unwrap_or(&TRAY[1].1);
    Menu::with_items(app, &[
        &MenuItem::with_id(app, "open", m[0], true, None::<&str>)?,
        &PredefinedMenuItem::separator(app)?,
        &CheckMenuItem::with_id(app, "watch", m[1], true, watching, None::<&str>)?,
        &PredefinedMenuItem::separator(app)?,
        &MenuItem::with_id(app, "quit", m[2], true, None::<&str>)?,
    ])
}

fn update_tray(app: &AppHandle) {
    let Some(tray) = app.tray_by_id("main") else { return };
    if let Ok(menu) = tray_menu(app) {
        let _ = tray.set_menu(Some(menu));
    }
    let s = app.state::<AppState>().settings.lock().unwrap().clone();
    let tip = if flag(&s, "clipboardWatch") {
        TRAY.iter().find(|(l, _)| *l == lang_of(&s)).map(|(_, m)| m[3]).unwrap_or("Izsiz")
    } else {
        "Izsiz"
    };
    let _ = tray.set_tooltip(Some(tip));
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    let icon = tauri::image::Image::from_bytes(include_bytes!("../trayTemplate@2x.png"))?;
    #[cfg(not(target_os = "macos"))]
    let icon = tauri::image::Image::from_bytes(include_bytes!("../tray.png"))?;
    TrayIconBuilder::with_id("main")
        .icon(icon)
        .icon_as_template(cfg!(target_os = "macos"))
        .menu(&tray_menu(app)?)
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "open" => show_window(app),
            "watch" => {
                let state = app.state::<AppState>();
                let on = !flag(&state.settings.lock().unwrap(), "clipboardWatch");
                let mut patch = Map::new();
                patch.insert("clipboardWatch".into(), Value::Bool(on));
                apply_settings(app, &state, patch);
            }
            "quit" => {
                app.state::<AppState>().quitting.store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                if cfg!(not(target_os = "macos")) {
                    show_window(tray.app_handle());
                }
            }
        })
        .build(app)?;
    update_tray(app);
    Ok(())
}

// ------------------------------------------------------------ başlat

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            deliver_paths(app, paths_from_args(&argv));
            show_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .manage(AppState::default())
        .setup(|app| {
            let handle = app.handle().clone();
            *app.state::<AppState>().settings.lock().unwrap() = load_settings(&handle);
            let _ = std::fs::remove_dir_all(paste_dir()); // önceki oturumdan kalan yapıştırmalar
            purge_clean_dir();
            let args: Vec<String> = std::env::args().collect();
            app.state::<AppState>().pending.lock().unwrap().extend(paths_from_args(&args));
            create_window(&handle)?;
            build_tray(&handle)?;
            watch_clipboard(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            settings_get, settings_set, renderer_ready, expand, read_file, write_output,
            clip_read_text, clip_write_text, clip_has_non_text, clip_watched_image, clip_replace_image, clip_paste, clip_copy_file, clip_copy_files, clip_seq, save_clean, clip_set_rgba, expand_hop,
            contextmenu_status, contextmenu_set, dev_log
        ])
        .build(tauri::generate_context!())
        .expect("İzsiz başlatılamadı");

    app.run(|app, event| match event {
        RunEvent::WindowEvent { label, event: WindowEvent::CloseRequested { api, .. }, .. } if label == "main" => {
            let state = app.state::<AppState>();
            let watching = flag(&state.settings.lock().unwrap(), "clipboardWatch");
            // Pano izleme açıksa pencere kapanınca tepside çalışmaya devam eder
            if watching && !state.quitting.load(Ordering::SeqCst) {
                api.prevent_close();
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
                #[cfg(target_os = "macos")]
                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => {
            let paths = urls.iter().filter_map(|u| u.to_file_path().ok()).map(|p| p.to_string_lossy().into_owned()).collect();
            deliver_paths(app, paths);
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => show_window(app),
        _ => {}
    });
}
