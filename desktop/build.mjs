// Arayüzü dist/ içine hazırlar: backend.js (çekirdek + Tauri köprüsü) paketlenir, diğer dosyalar kopyalanır.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const f of ['index.html', 'app.js', 'i18n.js', 'style.css', 'icon.png']) cpSync(`renderer/${f}`, `dist/${f}`);
await build({
  entryPoints: ['renderer/backend.js'],
  outfile: 'dist/backend.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['safari15', 'chrome110'],
  minify: true,
  logLevel: 'warning',
});
console.log('build ok');
