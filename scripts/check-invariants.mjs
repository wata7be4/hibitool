import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const MODULES_DIR = path.join(SRC_DIR, 'modules');
const INDEX_HTML = path.join(ROOT, 'index.html');
const EVOLUTION_LOG = path.join(ROOT, 'public', 'evolution-log.json');

const MAX_MODULES = 12;
const REQUIRED_MODULE_FILES = ['index.tsx', 'logic.ts', 'logic.test.ts'];
const VALID_ACTION_TYPES = new Set(['init', 'add', 'improve', 'fix', 'remove']);

const errors = [];

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function checkModules() {
  if (!fs.existsSync(MODULES_DIR)) {
    errors.push('src/modules directory is missing.');
    return;
  }

  const dirs = fs
    .readdirSync(MODULES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  if (dirs.length > MAX_MODULES) {
    errors.push(`Module count (${dirs.length}) exceeds MAX_MODULES (${MAX_MODULES}).`);
  }

  for (const modName of dirs) {
    const modPath = path.join(MODULES_DIR, modName);
    for (const file of REQUIRED_MODULE_FILES) {
      if (!fs.existsSync(path.join(modPath, file))) {
        errors.push(`Module "${modName}" is missing required file: ${file}`);
      }
    }
  }
}

function checkIndexHtmlNoExternalAssets() {
  if (!fs.existsSync(INDEX_HTML)) {
    errors.push('index.html is missing.');
    return;
  }
  const html = fs.readFileSync(INDEX_HTML, 'utf8');
  const tagPattern = /<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']/gi;
  let match;
  while ((match = tagPattern.exec(html)) !== null) {
    errors.push(`index.html references external URL: ${match[1]}`);
  }
}

function checkSourceNoExternalNetwork() {
  const forbiddenPatterns = [
    { regex: /\bfetch\s*\(\s*['"`]https?:\/\//i, label: 'external fetch()' },
    { regex: /\bXMLHttpRequest\b/, label: 'XMLHttpRequest' },
    { regex: /\bWebSocket\b/, label: 'WebSocket' },
    { regex: /\bnavigator\.sendBeacon\b/, label: 'navigator.sendBeacon' },
    { regex: /\bEventSource\b/, label: 'EventSource' },
  ];

  const files = walkFiles(SRC_DIR).filter(
    (file) => /\.(ts|tsx|js|jsx|mjs)$/.test(file) && !file.endsWith('.test.ts'),
  );

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const { regex, label } of forbiddenPatterns) {
      if (regex.test(content)) {
        errors.push(`Forbidden network API (${label}) detected in ${rel}`);
      }
    }
  }
}

function checkEvolutionLog() {
  if (!fs.existsSync(EVOLUTION_LOG)) {
    errors.push('public/evolution-log.json is missing.');
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(EVOLUTION_LOG, 'utf8'));
  } catch (err) {
    errors.push(`public/evolution-log.json is invalid JSON: ${err.message}`);
    return;
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    errors.push('public/evolution-log.json must be a non-empty JSON array.');
    return;
  }

  const requiredFields = ['date', 'version', 'actionType', 'title', 'summary', 'touchedModules'];
  for (const [idx, entry] of parsed.entries()) {
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`evolution-log.json[${idx}] must be an object.`);
      continue;
    }
    for (const field of requiredFields) {
      if (!(field in entry)) {
        errors.push(`evolution-log.json[${idx}] is missing field "${field}".`);
      }
    }
    if (!VALID_ACTION_TYPES.has(entry.actionType)) {
      errors.push(
        `evolution-log.json[${idx}] has invalid actionType "${entry.actionType}".`,
      );
    }
    if (!Array.isArray(entry.touchedModules)) {
      errors.push(`evolution-log.json[${idx}].touchedModules must be an array.`);
    }
  }
}

function checkCssLayerOrder() {
  const layerOrderPattern =
    /^@layer\s+reset\s*,\s*tokens\s*,\s*base\s*,\s*layout\s*,\s*components\s*,\s*utilities\s*;/;
  const cssFiles = walkFiles(SRC_DIR).filter((file) => file.endsWith('.css'));

  for (const file of cssFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (!/@layer\b/.test(content)) continue;
    const stripped = content.replace(/^\s*(?:\/\*[\s\S]*?\*\/\s*)*/, '');
    if (!layerOrderPattern.test(stripped)) {
      const rel = path.relative(ROOT, file);
      errors.push(
        `${rel} uses @layer without declaring "@layer reset, tokens, base, layout, components, utilities;" at the top of the file.`,
      );
    }
  }

  const mainTsxPath = path.join(SRC_DIR, 'main.tsx');
  if (fs.existsSync(mainTsxPath)) {
    const mainContent = fs.readFileSync(mainTsxPath, 'utf8');
    const cssImportIdx = mainContent.indexOf("import './styles/main.css'");
    const appImportIdx = mainContent.indexOf("import { App } from './App'");
    if (cssImportIdx === -1 || appImportIdx === -1 || cssImportIdx > appImportIdx) {
      errors.push("src/main.tsx must import './styles/main.css' before './App'.");
    }
  }
}

function checkPwaManifest() {
  const publicDir = path.join(ROOT, 'public');
  const manifestPath = path.join(publicDir, 'manifest.webmanifest');
  if (!fs.existsSync(manifestPath)) {
    errors.push('public/manifest.webmanifest is missing.');
  } else {
    let manifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (err) {
      errors.push(`public/manifest.webmanifest is invalid JSON: ${err.message}`);
    }
    if (manifest && typeof manifest === 'object') {
      for (const field of ['name', 'short_name', 'start_url']) {
        if (!manifest[field] || typeof manifest[field] !== 'string') {
          errors.push(`public/manifest.webmanifest is missing required string field "${field}".`);
        }
      }
      if (manifest.display !== 'standalone') {
        errors.push(`public/manifest.webmanifest display must be "standalone" (got "${manifest.display}").`);
      }
      if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
        errors.push('public/manifest.webmanifest must declare at least one icon.');
      } else {
        for (const icon of manifest.icons) {
          if (typeof icon?.src === 'string' && icon.src.startsWith('./')) {
            const rel = icon.src.slice(2);
            if (!fs.existsSync(path.join(publicDir, rel))) {
              errors.push(`public/manifest.webmanifest references missing icon file: public/${rel}`);
            }
          }
        }
      }
    }
  }

  if (fs.existsSync(INDEX_HTML)) {
    const html = fs.readFileSync(INDEX_HTML, 'utf8');
    if (!/<link\b[^>]*\brel\s*=\s*["']manifest["']/i.test(html)) {
      errors.push('index.html is missing <link rel="manifest" ...>.');
    }
  }

  const swPath = path.join(publicDir, 'sw.js');
  if (!fs.existsSync(swPath)) {
    errors.push('public/sw.js is missing.');
  } else {
    const swContent = fs.readFileSync(swPath, 'utf8');
    if (/https?:\/\//i.test(swContent)) {
      errors.push('public/sw.js must not reference external http(s) URLs.');
    }
  }
}

function checkOgpMetadata() {
  const ogpPath = path.join(ROOT, 'public', 'ogp.png');
  if (!fs.existsSync(ogpPath)) {
    errors.push('public/ogp.png is missing.');
  }
  if (fs.existsSync(INDEX_HTML)) {
    const html = fs.readFileSync(INDEX_HTML, 'utf8');
    if (!/<meta\b[^>]*property=["']og:image["'][^>]*content=["']https:\/\/wata7be4\.github\.io\/hibitool\/ogp\.png(?:\?[^"']*)?["']/i.test(html)) {
      errors.push('index.html is missing og:image pointing to https://wata7be4.github.io/hibitool/ogp.png.');
    }
    if (!/<meta\b[^>]*name=["']twitter:card["'][^>]*content=["']summary_large_image["']/i.test(html)) {
      errors.push('index.html is missing twitter:card="summary_large_image".');
    }
    if (!/<meta\b[^>]*name=["']note:card["'][^>]*content=["']summary_large_image["']/i.test(html)) {
      errors.push('index.html is missing note:card="summary_large_image".');
    }
  }
}

checkModules();
checkIndexHtmlNoExternalAssets();
checkSourceNoExternalNetwork();
checkEvolutionLog();
checkCssLayerOrder();
checkPwaManifest();
checkOgpMetadata();

if (errors.length > 0) {
  console.error('Invariant check failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('Invariant check passed (modules <= 12, required files, zero external network, valid evolution log, CSS layer order, PWA manifest, OGP metadata).');
