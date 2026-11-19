// Sağ tık menüsü:
//  - Windows: HKCU kayıt defterine "İzsiz ile temizle" / "Clean with Izsiz" komutu (yönetici izni gerekmez).
//  - macOS: ~/Library/Services içine Finder "Hızlı Eylem"i (Automator iş akışı).
use std::path::PathBuf;
use std::process::Command;

const LABELS: [(&str, &str); 2] = [("tr", "İzsiz ile temizle"), ("en", "Clean with Izsiz")];

fn label(lang: &str) -> &'static str {
    LABELS.iter().find(|(l, _)| *l == lang).map(|(_, s)| *s).unwrap_or(LABELS[1].1)
}

fn run(cmd: &str, args: &[&str]) -> bool {
    let mut c = Command::new(cmd);
    c.args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c.output().map(|o| o.status.success()).unwrap_or(false)
}

#[cfg(target_os = "macos")]
fn workflow(label: &str) -> PathBuf {
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    home.join("Library/Services").join(format!("{label}.workflow"))
}

#[cfg(target_os = "macos")]
fn esc(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// .app paketinin (macOS) veya .exe dosyasının (Windows) yolu
fn launcher() -> String {
    let exe = std::env::current_exe().unwrap_or_default();
    #[cfg(target_os = "macos")]
    {
        let s = exe.to_string_lossy();
        if let Some(i) = s.find(".app/") {
            return s[..i + 4].to_string();
        }
    }
    exe.to_string_lossy().into_owned()
}

#[cfg(windows)]
const WIN_KEYS: [&str; 2] = [r"HKCU\Software\Classes\*\shell\Izsiz", r"HKCU\Software\Classes\Directory\shell\Izsiz"];

pub fn installed() -> bool {
    #[cfg(windows)]
    return run("reg", &["query", WIN_KEYS[0]]);
    #[cfg(target_os = "macos")]
    return LABELS.iter().any(|(_, l)| workflow(l).exists());
    #[allow(unreachable_code)]
    false
}

pub fn install(lang: &str) {
    let label = label(lang);
    let exe = launcher();
    #[cfg(windows)]
    for key in WIN_KEYS {
        run("reg", &["add", key, "/ve", "/d", label, "/f"]);
        run("reg", &["add", key, "/v", "Icon", "/d", &exe, "/f"]);
        run("reg", &["add", key, "/v", "MultiSelectModel", "/d", "Player", "/f"]);
        run("reg", &["add", &format!(r"{key}\command"), "/ve", "/d", &format!("\"{exe}\" \"%1\""), "/f"]);
    }
    #[cfg(target_os = "macos")]
    {
        remove(); // dil değiştiyse eski adlı Hızlı Eylem kalmasın
        let dir = workflow(label).join("Contents");
        if std::fs::create_dir_all(&dir).is_err() {
            return;
        }
        let cmd = format!("open -a \"{exe}\" \"$@\"");
        let _ = std::fs::write(dir.join("Info.plist"), include_str!("templates/Info.plist").replace("{LABEL}", &esc(label)));
        let _ = std::fs::write(dir.join("document.wflow"), include_str!("templates/document.wflow").replace("{COMMAND}", &esc(&cmd)));
        run("/System/Library/CoreServices/pbs", &["-flush"]);
    }
    let _ = (label, exe);
}

pub fn remove() {
    #[cfg(windows)]
    for key in WIN_KEYS {
        run("reg", &["delete", key, "/f"]);
    }
    #[cfg(target_os = "macos")]
    {
        for (_, l) in LABELS {
            let _ = std::fs::remove_dir_all(workflow(l));
        }
        run("/System/Library/CoreServices/pbs", &["-flush"]);
    }
}
