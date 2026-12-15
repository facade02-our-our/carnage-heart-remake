/**
 * Zero-dependency TypeScript -> Single-File Offline HTML bundler.
 * Uses Node 22's built-in module.stripTypeScriptTypes (SWC/amaro) to produce
 * a self-contained dist-offline/carnage-heart.html that runs via file:///
 * on any Windows PC (Chrome/Edge) with zero installation required.
 */
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const ENTRY = path.resolve(ROOT, 'src/main.ts');
const CSS_FILE = path.resolve(ROOT, 'src/ui/styles.css');
const OUT_DIR = path.resolve(ROOT, 'dist-offline');
const OUT_FILE = path.join(OUT_DIR, 'carnage-heart.html');

const IMPORT_RE = /^\s*import\s+(?:type\s+)?(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"];?\s*$/gm;
const visited = new Set();
const orderedModules = [];

function collect(filePath) {
  const abs = path.resolve(filePath);
  if (visited.has(abs)) return;
  visited.add(abs);

  const raw = fs.readFileSync(abs, 'utf8');
  let match;
  IMPORT_RE.lastIndex = 0;
  while ((match = IMPORT_RE.exec(raw)) !== null) {
    const spec = match[1];
    if (spec.startsWith('.')) {
      const target = path.resolve(path.dirname(abs), spec);
      collect(target);
    }
  }
  orderedModules.push({ abs, rel: path.relative(ROOT, abs), raw });
}

collect(ENTRY);

const chunks = orderedModules.map(({ rel, raw }) => {
  const stripped = stripTypeScriptTypes(raw, { mode: 'strip' });
  // Remove import statements and export keywords for clean single-scope bundle
  const cleaned = stripped
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '');
  return `// --- Module: ${rel} ---\n${cleaned.trim()}\n`;
});

const bundledJs = `(() => {\n'use strict';\n${chunks.join('\n')}\n})();\n`;

// Verify syntax of bundled JavaScript before emitting HTML
new vm.Script(bundledJs, { filename: 'carnage-heart-bundle.js' });

const css = fs.readFileSync(CSS_FILE, 'utf8');
const html = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="《Carnage Heart》繁體中文 3D 復刻版 v3.1 — 外星起伏地形＆零依賴單檔離線版" />
  <title>Carnage Heart 繁體中文 3D 復刻版 v3.1（離線單檔版）</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="root"></div>
  <script>
${bundledJs}
  </script>
</body>
</html>
`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[build-offline] Bundled ${orderedModules.length} TS modules -> ${path.relative(ROOT, OUT_FILE)} (${kb} KB)`);
