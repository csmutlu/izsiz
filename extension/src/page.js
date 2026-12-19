// Sayfanın kendi "Linki kopyala" düğmeleri navigator.clipboard kullanır ve copy olayı üretmez.
// Bu yüzden bu dosya sayfanın içinde çalışıp o iki işlevi sarar. Boşta hiçbir iş yapmaz.
import { cleanLinks, cleanHtml } from './links.js';

const proto = globalThis.Clipboard?.prototype;
let on = true;
addEventListener('izsiz:links', (e) => { on = e.detail !== false; });

const safe = (fn, v) => { try { return fn(v); } catch { return v; } };

if (proto?.writeText) {
  const { writeText, write } = proto;
  proto.writeText = { writeText(text) {
    return writeText.call(this, on ? safe(cleanLinks, String(text)) : text);
  } }.writeText;

  proto.write = { write(items) {
    if (!on) return write.call(this, items);
    let out = items;
    try {
      out = Array.from(items, (item) => {
        const types = item.types;
        if (!types.some((t) => t === 'text/plain' || t === 'text/html')) return item;
        const data = {};
        for (const t of types) {
          const fn = t === 'text/plain' ? cleanLinks : t === 'text/html' ? cleanHtml : null;
          data[t] = !fn ? item.getType(t)
            : item.getType(t).then(async (b) => new Blob([safe(fn, await b.text())], { type: t }));
        }
        return new ClipboardItem(data, { presentationStyle: item.presentationStyle });
      });
    } catch { out = items; }
    return write.call(this, out);
  } }.write;
}
