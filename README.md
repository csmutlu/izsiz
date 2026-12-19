# Izsiz

[Türkçe](README.tr.md)

Izsiz strips metadata from your files and tracking junk from the links you share. It works offline on macOS, Windows and Android/iOS.

*İzsiz* is Turkish for "traceless".

## Why

Photos carry the GPS coordinates of where they were taken and the serial number of your camera. A Word file keeps the author's name, the company and sometimes the folder it was saved in, which usually includes your username. Links shared from X or Instagram end in things like `?s=19&t=...` or `?igsh=...`, which tie the link back to your account.

Most tools that clean this up are websites, so you have to upload the file you're trying to keep private. Izsiz does all of it locally. Nothing is uploaded. The only feature that goes online is opening short links, and it's off until you turn it on.

## What it removes

| File type | Removed |
|---|---|
| JPG, PNG, WebP, GIF | EXIF (GPS, camera make/model, serial number, date, software), XMP, IPTC, comments, thumbnails, data hidden after the end of the image |
| HEIC / AVIF | EXIF and XMP |
| PDF | Author, title, creator app, dates, XMP, document ID, earlier saved versions, comment authors, signature details, EXIF in embedded photos |
| DOCX / XLSX / PPTX | Author, last modified by, company, manager, editing time, custom properties, tracked-change and comment authors, account IDs, the local path the file was saved in, EXIF in embedded photos |
| ODT / ODS / ODP | Author, generator, dates, comment authors |
| MP4 / MOV | GPS, device model, software, creation dates |
| MP3 | ID3v1/v2 and APE tags |
| SVG | Metadata, comments, Inkscape document name and export path |
| TXT, CSV, MD, ... | Invisible characters that can be used to fingerprint copied text (zero-width spaces, Unicode tag characters) |
| ZIP | Photos and videos inside are cleaned, and file dates are reset |

Originals are never touched. The cleaned copy gets a random name like `3f9a0c7be41d2856.jpg` (you can switch to `name_clean.ext` in settings) and is written as a brand-new file, so filesystem extras like the creation date, the "downloaded from" attribute and Finder tags don't come along.

The photo's orientation flag is kept by default, so pictures don't end up sideways. You can turn that off in settings.

### Links

Tracking parameters are stripped for X/Twitter, Instagram, TikTok, YouTube (`si`), Spotify, Threads, Reddit, Facebook, LinkedIn and others. Several hundred known parameters (`utm_*`, `fbclid`, `gclid`, email, ad and affiliate IDs) go everywhere else, and shops and search engines have their own rules. Amazon links are reduced to `/dp/ID`. Redirect links from Google, Bing, Facebook, Outlook Safe Links and affiliate networks are unwrapped. Signed and sign-in links are left alone, because changing them breaks them.

```
https://x.com/user/status/1234567890?s=19&t=AbCdEf   ->  https://x.com/user/status/1234567890
https://www.instagram.com/reel/C8xyz/?igsh=MWQ1ZGUx  ->  https://www.instagram.com/reel/C8xyz/
```

Short links (`vt.tiktok.com`, `t.co`, `bit.ly`, `pin.it`, `maps.app.goo.gl`, ...) carry the code in the address itself, and only the site behind them knows where they go. By default Izsiz just warns you about them. If you turn on **Open short links** in settings (macOS, Windows, Android), it asks the short link's site for the address and cleans that:

- The request has no cookies and no account, like a private tab, and nothing is stored.
- It stops at the last short link. The page you're linking to is never contacted.
- The site still sees your IP address and which link was opened.
- A few sites only reveal the address to logged-in users. Then the link stays as it is and Izsiz tells you.

## Download

Grab the latest build from [Releases](https://github.com/csmutlu/izsiz/releases):

- **macOS (Apple Silicon):** `Izsiz-<version>-mac-arm64.dmg`
- **Windows 10/11 (x64):** `Izsiz-<version>-windows-x64.exe`. It's a single file, nothing to install. Windows 10 needs the WebView2 runtime, which most machines already have.
- **Android:** `Izsiz-<version>-android.apk`. The `-arm64` one is smaller and works on any recent phone.
- **Chrome, Brave, Edge:** `Izsiz-<version>-extension.zip`. Unzip it, open `chrome://extensions`, turn on Developer mode, click Load unpacked and pick the folder.

The builds aren't signed with a paid certificate, so the first launch needs one extra step:

- **macOS:** right-click the app → Open → Open.
- **Windows:** "Windows protected your PC" → More info → Run anyway.
- **Android:** allow installing from your browser or file manager when asked.

## Features

**Inspect without cleaning**

Both apps have an Inspect tab that only reads a file and shows what it carries, grouped by what it gives away: location (with a map link), who you are (author, owner, contact details), which device made it (make, model, serial numbers, computer name), when, and with which software. Each field has a short note on why it matters. Nothing is written or removed. If you like what you see, hit Clean.

On Android, photos picked inside an app come through with the location already stripped by the system. To see the real location, open the Inspect tab and share the photo from your gallery to Izsiz.

**Desktop (Tauri)**
- Small and quick: about 4 MB, opens instantly. It uses the system's own web view instead of bundling a browser.
- Drag and drop files or whole folders.
- **Paste from clipboard:** press the button or ⌘V / Ctrl+V. It works out whether you copied a link, an image or a file. The clean version goes right back to your clipboard, ready to paste, and nothing is saved to disk unless you press Save. Cleaned images also have a Copy image button.
- **Clipboard watching:** every link you copy is cleaned on the spot. On macOS copied images lose their metadata too; files copied in Finder are left alone. It keeps running from the tray after you close the window. On macOS you'll be asked once to allow pasting from other apps.
- **Right-click menu:** turn it on in Settings and "Clean with Izsiz" shows up in Finder (Quick Actions) and in Windows Explorer ("Show more options").
- **Strict mode:** redraws JPG/PNG/WebP images from raw pixels, so anything hidden in the encoding is gone too.

**Mobile (Expo / React Native)**
- Pick photos, videos or files, or tap Paste from clipboard: it works out whether you copied a link, an image or a file, and puts the clean version back on the clipboard.
- **Automatic clipboard cleaning (Android):** a copied link or image is cleaned when you open the app. Android doesn't let apps read the clipboard in the background, so there is also a "Clean clipboard" quick settings tile that does it in one tap.
- **Share menu:** share a post from Instagram/X/TikTok to Izsiz, and the clean link lands in your clipboard. Share a photo from the gallery to get a clean copy.
- Save back to the gallery or share the cleaned file.

**Browser extension (Chrome, Brave, Edge)**
- Cleans links as you copy them: site "Copy link" buttons, selected text, and right-click → Copy link address.
- Strips metadata from images you paste into a site, before the site gets them.
- Click the icon and press Paste from clipboard to clean whatever you copied: a link, an image or a file. Clean links and images go back to your clipboard; browsers don't allow that for other files, so those are downloaded. Open it in a tab to drag in images, PDFs and other files.
- Only runs when you copy, paste or open it. It makes no network requests and needs two permissions: storage for its settings and clipboard access for the Paste from clipboard button. It reads the clipboard only when you press that button.

Both apps are available in English and Turkish, following the system language. You can switch in settings.

## Project layout

```
core/     cleaning engine, plain JavaScript with no Node or browser APIs; shared by both apps
desktop/  Tauri app (Rust + the system web view) for macOS and Windows
mobile/   Expo app for Android and iOS
extension/  browser extension, uses the same core
```

The core parses each format by hand, walking JPEG segments, PNG chunks and MP4 boxes, and drops what it doesn't need. Pixels are never re-encoded unless strict mode is on, so quality doesn't change. PDF goes through [pdf-lib](https://github.com/Hopding/pdf-lib) and ZIP-based formats through [fflate](https://github.com/101arrowz/fflate).

## Building

Requires Node 20+. The core tests also need Python 3 with Pillow (`pip install pillow`) to generate and verify sample images.

```bash
cd core && npm install && npm test
```

The tests generate sample files stuffed with GPS coordinates, author names and company info, clean them, then check that nothing leaked and that the files still open.

**Desktop**

Needs Rust (via [rustup](https://rustup.rs)) on top of Node.

```bash
cd desktop
npm install
npm run dev          # run in dev
npm run dist:mac     # .app and .dmg
```

The Windows build can be made on Windows with `npx tauri build`, or from a Mac with [cargo-xwin](https://github.com/rust-cross/cargo-xwin) and `lld` (`npm run dist:win`). The engine runs inside the window, so the Rust side only handles files, the clipboard, the tray and the right-click menu.

**Extension**

```bash
cd core && npm install
cd ../extension && npm install && npm run build
```

Then open `chrome://extensions`, turn on Developer mode, click Load unpacked and pick `extension/dist`.

**Mobile**

The share menu needs native code, so Expo Go won't work. Use a development build:

```bash
cd mobile
npm install
npx expo run:android
npx expo run:ios
```

For a release APK:

```bash
cd mobile
IZSIZ_RELEASE=1 npx expo prebuild --platform android
cd android && IZSIZ_RELEASE=1 ./gradlew assembleRelease
```

Use `IZSIZ_OFFLINE=1` instead to build without the internet permission. The "Open short links" setting is then hidden.

## Limits

- Encrypted PDFs and password-protected archives are skipped.
- PDF and Office files inside a ZIP aren't cleaned; clean them separately.
- A digitally signed PDF loses its signature when cleaned. That's unavoidable, since the signature covers the metadata.
- Metadata is only part of the story. A photo can still give away where you are through what's in it.

## License

[MIT](LICENSE)
