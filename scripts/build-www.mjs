// Builds www/ (used by the Windows app, the Android app and the web version) from src/app.html.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = p => path.join(root, 'src', p);
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });

let app = fs.readFileSync(src('app.html'), 'utf8');
const swaps = {
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js': 'vendor/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js': 'vendor/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js': 'vendor/xlsx.full.min.js',
};
for (const [from, to] of Object.entries(swaps)) {
  if (!app.includes(from)) throw new Error('Library tag not found: ' + from);
  app = app.replace(from, to);
}

// Version shown under Settings > Developer options.
const build = process.env.GITHUB_RUN_NUMBER ? `1.0.${process.env.GITHUB_RUN_NUMBER}` : 'dev';
app = app.replace("'__APP_BUILD__'", JSON.stringify(build));

// The assistant (chat and checks on the books) lives in its own files, loaded after the main script.
for (const f of ['checks.js', 'assistant.js']) fs.copyFileSync(src(f), path.join(out, f));

// Cloud settings: environment variables win (CI), else src/config.js.
let config = fs.readFileSync(src('config.js'), 'utf8');
if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
  config = `window.DJ_CLOUD=${JSON.stringify({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY, company: process.env.DJ_COMPANY || 'main' })};\n`;
}
fs.writeFileSync(path.join(out, 'config.js'), config);
for (const f of ['gateway.css', 'gateway.js']) fs.copyFileSync(src(f), path.join(out, f));

fs.copyFileSync(src('mailbills.js'), path.join(out, 'mailbills.js'));

// Copies the libraries, including vendor/ocr (the free offline bill reader: Tesseract, its language data and pdf.js).
fs.cpSync(src('vendor'), path.join(out, 'vendor'), { recursive: true });
if (fs.existsSync(path.join(root, 'assets', 'icon.png'))) fs.copyFileSync(path.join(root, 'assets', 'icon.png'), path.join(out, 'icon.png'));

// Quick unlock (all versions) and the website extras: installable, works offline, security headers.
for (const f of ['unlock.js', 'web/pwa.js', 'web/_headers']) fs.copyFileSync(src(f), path.join(out, path.basename(f)));
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'DJ Impex Books', short_name: 'DJ Books', id: './', start_url: './', scope: './', display: 'standalone',
  background_color: '#eef1f4', theme_color: '#eef1f4', icons: [{ src: 'icon.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' }],
}, null, 2));

const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="icon" href="icon.png">
<link rel="apple-touch-icon" href="icon.png">
<link rel="manifest" href="manifest.webmanifest" crossorigin="use-credentials">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="DJ Books">
<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
<script src="config.js"></script>
<script src="vendor/supabase.js"></script>
<style>${fs.readFileSync(src('unlock.css'), 'utf8')}</style>
<script src="unlock.js"></script>
<script src="pwa.js"></script>
</head><body>
${app}
<script src="mailbills.js"></script>
<script src="checks.js"></script>
<script src="assistant.js"></script>
</body></html>`;
fs.writeFileSync(path.join(out, 'index.html'), doc);

// The offline copy is renewed whenever any built file changes.
const hash = crypto.createHash('sha256');
for (const f of fs.readdirSync(out, { recursive: true }).sort()) { const p = path.join(out, f); if (fs.statSync(p).isFile()) hash.update(f).update(fs.readFileSync(p)); }
// Every file beside index.html works offline from the first visit; the large libraries are added when first used.
const core = ['./', 'vendor/supabase.js', ...fs.readdirSync(out).filter(f => !['index.html', '_headers', 'vendor'].includes(f))];
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(src('web/sw.js'), 'utf8')
  .replace('__BUILD_ID__', hash.digest('hex').slice(0, 12)).replace('__CORE__', JSON.stringify(core)));
console.log('www/ built:', fs.readdirSync(out).join(', '));
