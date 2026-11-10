// «Foto fixa» del Taller: textos, posicions al píxel, imatges, stickers i llista, per idioma.
// Compara la web amb tests/golden/*.json i falla si alguna cosa ha canviat.
//   node tests/golden.cjs            compara
//   node tests/golden.cjs --update   reescriu la foto fixa (només quan el contingut o el disseny han de canviar a posta)
const fs = require('fs');
const path = require('path');
const { BASE, launch } = require('./lib.cjs');

const BASELINE = path.join(__dirname, 'golden');
const LANGS = ['ca', 'es', 'en'];
const update = process.argv.includes('--update');

async function snapshot(browser, lang) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ca-ES' });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: 'load' });
  await page.waitForTimeout(2200);
  const snap = await page.evaluate(() => {
    const r1 = (n) => Math.round(parseFloat(n) * 10) / 10;
    const pieces = [...document.querySelectorAll('#layer-main .tile:first-child .piece')].map((el) => ({
      pid: el.dataset.pid, i: +el.dataset.i, left: r1(el.style.left), top: r1(el.style.top), width: r1(el.style.width),
      alt: el.querySelector('img').alt, cap: el.querySelector('.piece__cap').textContent, src: el.querySelector('img').getAttribute('src'),
    }));
    const art = [...document.querySelectorAll('#layer-back .tile:first-child .art, #layer-accent .tile:first-child .art')].map((el) => ({
      left: r1(el.style.left), top: r1(el.style.top), width: r1(el.style.width), orange: el.classList.contains('art--orange'), src: el.querySelector('img').getAttribute('src'),
    }));
    return {
      html: { lang: document.documentElement.lang, title: document.title },
      filters: [...document.querySelectorAll('#filters button')].map((b) => b.textContent),
      pieces, art,
      tile: [document.querySelector('#layer-main .tile').style.width, document.querySelector('#layer-main .tile').style.height],
      start: document.getElementById('layer-main').style.transform,
      list: document.getElementById('llista').innerText,
      listImgs: [...document.querySelectorAll('#llista img')].map((i) => i.alt),
      about: document.getElementById('about').innerText,
      aboutAlt: document.querySelector('#about figure img').alt,
      mail: document.querySelector('#about .about__links a').href,
    };
  });
  await ctx.close();
  return { ...snap, problems };
}

// Només es normalitza l'origen de les URL absolutes (local o publicat); tot el que ve després ha de coincidir.
const rel = (s) => (typeof s === 'string' ? s.replace(/^https?:\/\/[^/]+(\/[^/]+)?\/(?=assets\/)/, '') : s);
const norm = (d) => ({ ...d, pieces: d.pieces.map((p) => ({ ...p, src: rel(p.src) })), art: d.art.map((x) => ({ ...x, src: rel(x.src) })) });

function compare(lang, before, now) {
  const o = norm(before), n = norm(now);
  let diffs = 0, ok = 0;
  const same = (what, x, y) => {
    if (JSON.stringify(x) === JSON.stringify(y)) { ok++; return; }
    diffs++;
    console.log(`  DIFF [${lang}] ${what}\n     abans : ${JSON.stringify(x)?.slice(0, 200)}\n     ara   : ${JSON.stringify(y)?.slice(0, 200)}`);
  };
  same('html lang/title', o.html, n.html);
  same('filtres', o.filters, n.filters);
  same('mida de la rajola', o.tile, n.tile);
  same('punt d\'inici (càmera)', o.start, n.start);
  same('nombre de peces', o.pieces.length, n.pieces.length);
  for (let i = 0; i < Math.max(o.pieces.length, n.pieces.length); i++) same(`peça ${i} (${o.pieces[i]?.pid}/${o.pieces[i]?.i})`, o.pieces[i], n.pieces[i]);
  same('stickers (posició, mida, color)', o.art.map(({ left, top, width, orange }) => ({ left, top, width, orange })), n.art.map(({ left, top, width, orange }) => ({ left, top, width, orange })));
  same('stickers (fitxers)', o.art.map((x) => x.src.split('/').pop()), n.art.map((x) => x.src.split('/').pop()));
  same('stickers: carpeta pròpia', true, n.art.every((x) => x.src.includes('assets/stickers/')));
  same('llista (text sencer)', o.list, n.list);
  same('llista (alts)', o.listImgs, n.listImgs);
  same('Sobre mi (text sencer)', o.about, n.about);
  same('Sobre mi (alt retrat)', o.aboutAlt, n.aboutAlt);
  same('correu', o.mail, n.mail);
  same('cap error/avís a la consola', [], n.problems);
  console.log(`[${lang}] ${ok} comprovacions iguals`);
  return diffs;
}

(async () => {
  const browser = await launch();
  let diffs = 0;
  for (const lang of LANGS) {
    const now = await snapshot(browser, lang);
    const file = path.join(BASELINE, `${lang}.json`);
    if (update) {
      fs.mkdirSync(BASELINE, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(now, null, 1));
      console.log(`[${lang}] foto fixa escrita: ${now.pieces.length} peces, ${now.art.length} stickers, ${now.problems.length} problemes de consola`);
    } else {
      diffs += compare(lang, JSON.parse(fs.readFileSync(file, 'utf8')), now);
    }
  }
  await browser.close();
  if (update) return;
  console.log(diffs ? `\n${diffs} DIFERÈNCIES` : '\nIDÈNTIC: el tauler no ha canviat en res (textos, posicions al píxel, imatges, stickers, idiomes).');
  process.exit(diffs ? 1 : 0);
})().catch((e) => { console.error('SCRIPT FAILED', e); process.exit(2); });
