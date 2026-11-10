// Coses comunes de les proves: navegador, URL base i carpetes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');
const DOCS = path.join(REPO, 'docs');
// BASE apunta a la web a provar: local (per defecte) o la publicada, p. ex. BASE=https://usuari.github.io/web-gil
const BASE = (process.env.BASE || 'http://127.0.0.1:8137').replace(/\/$/, '');
// Carpeta per a captures i fitxers temporals (fora del repo).
const TMP = path.join(os.tmpdir(), 'web-gil-tests');
fs.mkdirSync(TMP, { recursive: true });

// Fa servir l'Edge o el Chrome que ja hi ha instal·lat; CHROME_PATH el força.
const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

function browserPath() {
  const found = CANDIDATES.find((p) => p && fs.existsSync(p));
  if (!found) throw new Error('No trobo Edge ni Chrome. Defineix CHROME_PATH amb la ruta de l\'executable.');
  return found;
}

function launch(extra = {}) {
  const { chromium } = require('playwright-core');
  return chromium.launch({ executablePath: browserPath(), headless: true, ...extra });
}

module.exports = { REPO, DOCS, BASE, TMP, browserPath, launch };
