/**
 * Zero-dependency Carnage Heart V4.1 Mobile Landscape PWA & Single-File Offline Builder.
 * Reads modular v4/ source + v4/styles.css + v4/mobile-landscape.css + v4/pwa/
 * and emits:
 *   1. dist-pwa/ (GitHub Pages ready PWA with manifest, icons, Service Worker)
 *   2. dist-offline/carnage-heart.html & releases/carnage-heart-v4.1-mobile-offline.html
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const V4_DIR = path.resolve(ROOT, 'v4');
const MODULES_LIST = JSON.parse(fs.readFileSync(path.join(V4_DIR, 'modules.json'), 'utf8'));
const BASE_CSS = fs.readFileSync(path.join(V4_DIR, 'styles.css'), 'utf8');
const MOBILE_CSS = fs.readFileSync(path.join(V4_DIR, 'mobile-landscape.css'), 'utf8');

const chunks = MODULES_LIST.map((relJs) => {
  const fullPath = path.join(V4_DIR, relJs);
  const code = fs.readFileSync(fullPath, 'utf8').trimEnd();
  return `// --- Module: ${relJs} ---\n${code}\n`;
});

const bundledJs = `(() => {\n'use strict';\n${chunks.join('\n')}\n})();\n`;

// Syntax-check bundled JS before emitting any HTML
new vm.Script(bundledJs, { filename: 'carnage-heart-v4.1-bundle.js' });

function renderHtml({ isPwa }) {
  const pwaHeadTags = isPwa
    ? `  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="./icons/apple-touch-icon.png" />`
    : '';

  const swSnippet = isPwa
    ? `  <script>
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  </script>`
    : '';

  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#0d1219" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="Carnage Heart" />
  <meta name="description" content="《Carnage Heart》V4.1 繁體中文復刻版 — 手機橫屏 PWA・4槽模組化IC・大戰場・WebGL 3D" />
  <title>Carnage Heart V4.1 繁體中文復刻版（手機橫屏 PWA / WebGL 3D）</title>
${pwaHeadTags}
  <style>
${BASE_CSS}
${MOBILE_CSS}
  </style>
</head>
<body>
  <div id="root"></div>
  <script>
${bundledJs}
  </script>
${swSnippet}
</body>
</html>
`;
}

// 1. Emit PWA directory (dist-pwa/)
const PWA_OUT = path.resolve(ROOT, 'dist-pwa');
fs.mkdirSync(path.join(PWA_OUT, 'icons'), { recursive: true });
const pwaHtml = renderHtml({ isPwa: true });
fs.writeFileSync(path.join(PWA_OUT, 'index.html'), pwaHtml, 'utf8');
fs.writeFileSync(path.join(PWA_OUT, '.nojekyll'), '', 'utf8');
fs.copyFileSync(path.join(V4_DIR, 'pwa', 'manifest.webmanifest'), path.join(PWA_OUT, 'manifest.webmanifest'));
fs.copyFileSync(path.join(V4_DIR, 'pwa', 'sw.js'), path.join(PWA_OUT, 'sw.js'));

const iconDir = path.join(V4_DIR, 'pwa', 'icons');
if (fs.existsSync(iconDir)) {
  for (const file of fs.readdirSync(iconDir)) {
    if (file.endsWith('.png')) {
      fs.copyFileSync(path.join(iconDir, file), path.join(PWA_OUT, 'icons', file));
    }
  }
}

// 2. Emit Single-File Offline HTML (dist-offline/ & releases/)
const offlineHtml = renderHtml({ isPwa: false });
const OFFLINE_OUT = path.resolve(ROOT, 'dist-offline');
fs.mkdirSync(OFFLINE_OUT, { recursive: true });
fs.writeFileSync(path.join(OFFLINE_OUT, 'carnage-heart.html'), offlineHtml, 'utf8');

const RELEASE_FILE = path.resolve(ROOT, 'releases', 'carnage-heart-v4.1-mobile-offline.html');
fs.mkdirSync(path.dirname(RELEASE_FILE), { recursive: true });
fs.writeFileSync(RELEASE_FILE, offlineHtml, 'utf8');

const pwaKb = (Buffer.byteLength(pwaHtml, 'utf8') / 1024).toFixed(1);
const offKb = (Buffer.byteLength(offlineHtml, 'utf8') / 1024).toFixed(1);
console.log(`[build-v4-pwa] Bundled ${MODULES_LIST.length} modules -> dist-pwa/index.html (${pwaKb} KB) & releases/carnage-heart-v4.1-mobile-offline.html (${offKb} KB)`);
