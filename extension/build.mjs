// Eklentiyi dist/ içine derler. Chrome'da "Paketlenmemiş öğe yükle" ile bu klasör seçilir.
import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
cpSync('static', 'dist', { recursive: true });
for (const s of [16, 48, 128]) cpSync(`icons/${s}.png`, `dist/${s}.png`);
await build({
  entryPoints: ['src/page.js', 'src/content.js', 'src/popup.js'],
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome111'],
  minify: true,
  charset: 'ascii',
  logLevel: 'warning',
});
console.log('build ok');
