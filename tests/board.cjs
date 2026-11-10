// Escenaris del tauler i del tope: es parteix del contingut real de docs/content i s'hi fan canvis en memòria (page.route).
const fs = require('fs');
const path = require('path');
const { DOCS, BASE, launch } = require('./lib.cjs');
const read = (n) => JSON.parse(fs.readFileSync(path.join(DOCS, 'content', n), 'utf8'));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ok   ' : '  FAIL ') + m); };

async function scenario(browser, name, mutate, opts = {}) {
  console.log(`\n== ${name}`);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: opts.locale || 'ca-ES' });
  const page = await ctx.newPage();
  const logs = [], errors = [];
  page.on('console', (m) => { if (m.type() === 'warning') logs.push(m.text()); if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const data = { 'site.json': read('site.json'), 'projects.json': read('projects.json'), 'about.json': read('about.json') };
  if (mutate) mutate(data);
  for (const n of Object.keys(data)) {
    await page.route('**/content/' + n, (route) => {
      if (opts.fail === n) return route.fulfill({ status: opts.status || 500, body: opts.body || 'boom' });
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data[n]) });
    });
  }
  await page.goto(BASE + '/' + (opts.query || ''), { waitUntil: 'load' });
  await page.waitForTimeout(2200);
  return { ctx, page, logs, errors, data };
}

const state = (page) => page.evaluate(() => {
  const t = document.querySelector('#layer-main .tile');
  const pcs = [...document.querySelectorAll('#layer-main .tile:first-child .piece')].map((e) => ({ l: parseFloat(e.style.left), t: parseFloat(e.style.top), w: parseFloat(e.style.width), h: e.offsetHeight, pid: e.dataset.pid, i: +e.dataset.i }));
  return {
    pieces: pcs, tileW: t && parseFloat(t.style.width), tileH: t && parseFloat(t.style.height),
    filters: [...document.querySelectorAll('#filters button')].map((b) => b.textContent),
    listProjects: document.querySelectorAll('#llista .list__item').length,
    listPhotos: document.querySelectorAll('#llista .list__thumbs button').length,
    stickers: document.querySelectorAll('#layer-back .tile:first-child .art, #layer-accent .tile:first-child .art').length,
    view: document.body.dataset.view,
  };
});
const overlaps = (pieces, TW, TH) => {
  let n = 0;
  for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) {
    for (const ox of [-TW, 0, TW]) for (const oy of [-TH, 0, TH]) {
      const A = pieces[a], B = pieces[b];
      if (A.l < B.l + ox + B.w && A.l + A.w > B.l + ox && A.t < B.t + oy + B.h && A.t + A.h > B.t + oy) n++;
    }
  }
  return n;
};
const flagOnly = (d, pred) => d['projects.json'].projects.forEach((p) => p.photos.forEach((ph, i) => { ph.board = pred(p, ph, i); }));

(async () => {
  const browser = await launch();

  // 1) Tope: 42 marcades pero el tope baixa a 30
  { const { ctx, page, logs, errors } = await scenario(browser, '1. tope 30 amb 42 fotos marcades', (d) => { d['site.json'].boardLimit = 30; });
    const s = await state(page);
    ok(s.pieces.length === 30, `taulell: ${s.pieces.length} peces (tope 30)`);
    ok(logs.some((l) => /42 fotos marcades i el tope és 30/.test(l)), 'avís a la consola explicant el tall');
    ok(Math.abs(s.tileW - 3200 * Math.sqrt(30 / 42)) < 1, `rajola escalada per a 30 peces: ${Math.round(s.tileW)}x${Math.round(s.tileH)}`);
    ok(s.listPhotos === 42 && s.listProjects === 5, `llista: ${s.listProjects} projectes i ${s.listPhotos} fotos (la llista NO té límit)`);
    ok(overlaps(s.pieces, s.tileW, s.tileH) === 0, 'cap peça solapada');
    ok(errors.length === 0, 'sense errors'); await ctx.close(); }

  // 2) Poques fotos: només 10 marcades
  { const { ctx, page, errors } = await scenario(browser, '2. només 10 fotos al taulell', (d) => { let n = 0; flagOnly(d, () => n++ < 10); });
    const s = await state(page);
    ok(s.pieces.length === 10, `taulell: ${s.pieces.length} peces`);
    ok(Math.abs(s.tileW - 3200 * 0.7) < 1, `rajola mínima (0,7×): ${Math.round(s.tileW)}`);
    ok(s.listPhotos === 42, 'la llista segueix mostrant les 42 fotos');
    ok(overlaps(s.pieces, s.tileW, s.tileH) === 0, 'cap peça solapada');
    ok(errors.length === 0, 'sense errors'); await ctx.close(); }

  // 3) Cap marcada: no pot quedar buit
  { const { ctx, page, logs } = await scenario(browser, '3. cap foto marcada', (d) => flagOnly(d, () => false));
    const s = await state(page);
    ok(s.pieces.length === 42, `no queda buit: surten les ${s.pieces.length} primeres`);
    ok(logs.some((l) => /cap foto marcada/.test(l)), 'avís a la consola'); await ctx.close(); }

  // 4) Categories: només instal·lacions i escenografia al taulell -> el filtre FARS desapareix; un projecte sense fotos al taulell no hi surt però sí a la llista
  { const { ctx, page } = await scenario(browser, '4. FARS sense fotos al taulell', (d) => flagOnly(d, (p) => p.category !== 'fars'));
    const s = await state(page);
    ok(JSON.stringify(s.filters) === JSON.stringify(['Tot', 'Instal·lacions', 'Escenografia']), `filtres: ${s.filters.join(' / ')} (sense FARS)`);
    ok(!s.pieces.some((p) => p.pid === 'fars'), 'cap peça de FARS al taulell');
    ok(s.listProjects === 5, 'FARS segueix a la llista'); ok(s.stickers === 7, 'els 7 stickers segueixen (no depenen dels projectes)'); await ctx.close(); }

  // 5) Els stickers no depenen de les fotos: esborro tot el projecte FARS
  { const { ctx, page, errors } = await scenario(browser, '5. projecte FARS esborrat del tot', (d) => { d['projects.json'].projects = d['projects.json'].projects.filter((p) => p.id !== 'fars'); });
    const s = await state(page);
    ok(s.stickers === 7, `stickers: ${s.stickers}/7 amb el projecte esborrat`);
    ok(s.listProjects === 4 && s.pieces.every((p) => p.pid !== 'fars'), `${s.listProjects} projectes, cap peça de FARS`);
    ok(errors.length === 0, 'sense errors'); await ctx.close(); }

  // 6) Projecte nou: categoria no definida, sense boardSize, només text en català
  { const { ctx, page, errors } = await scenario(browser, '6. projecte nou (categoria nova, sense mida, només català)', (d) => {
      const base = d['projects.json'].projects[0];
      d['projects.json'].projects.push({
        id: 'nou', category: 'pintura', year: '2027', place: 'Barcelona',
        title: { ca: 'Projecte nou' }, text: { ca: 'Descripció només en català.' },
        photos: [base.photos[0], base.photos[1]].map((ph, i) => ({ file: ph.file, w: ph.w, h: ph.h, board: true, alt: { ca: 'Foto nova ' + (i + 1) } })),
      });
      // 42 marcades + 2 = 44 > tope 42: l'ha de tallar
    });
    const s = await state(page);
    ok(s.pieces.length === 42, `tope respectat: ${s.pieces.length} peces`);
    ok(s.listProjects === 6 && s.listPhotos === 44, `llista: ${s.listProjects} projectes, ${s.listPhotos} fotos (inclou les 2 que no caben al taulell)`);
    ok(errors.length === 0, 'categoria desconeguda i sense boardSize no trenquen res');
    await page.click('.langs [data-lang="es"]'); await page.waitForTimeout(400);
    const txt = await page.evaluate(() => ({ list: document.getElementById('llista').innerText.includes('Descripció només en català.'), miss: window.GIL.missing.filter((m) => m.startsWith('nou.')) }));
    ok(txt.list, 'sense traducció: es veu el català en lloc de quedar en blanc');
    ok(txt.miss.length >= 2, `GIL.missing apunta el que falta: ${txt.miss.join(', ')}`); await ctx.close(); }

  // 7) Viewer: des del taulell només les fotos del taulell del projecte; des de la llista, totes
  { const { ctx, page } = await scenario(browser, '7. el visor segons d\'on s\'obre', (d) => {
      // Balloon: només les 2 primeres fotos al taulell (de 4)
      d['projects.json'].projects[0].photos.forEach((ph, i) => { ph.board = i < 2; });
    });
    await page.evaluate(() => { const o = GilViewer.open; window.__c = []; GilViewer.open = (x) => { window.__c.push({ n: x.items.length, src: x.items[x.index].src.split('/').pop() }); return o(x); }; });
    const t = await page.evaluate(() => {
      const el = [...document.querySelectorAll('#layer-main .tile:first-child .piece[data-pid="balloon"]')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 80; });
      el.scrollIntoView?.(); return el ? { i: el.dataset.i } : null;
    });
    // open from the board through the keyboard path (no need to find it on screen)
    await page.evaluate(() => document.querySelector('#layer-main .tile:first-child .piece[data-pid="balloon"]').click());
    await page.waitForTimeout(500);
    const c1 = await page.evaluate(() => window.__c.at(-1));
    ok(c1.n === 2, `des del taulell: el visor té ${c1.n} fotos (les 2 del taulell, no les 4)`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    await page.click('#viewtoggle'); await page.waitForTimeout(400);
    await page.locator('#llista .list__thumbs button[data-pid="balloon"]').nth(3).click(); await page.waitForTimeout(500);
    const c2 = await page.evaluate(() => window.__c.at(-1));
    ok(c2.n === 4 && c2.src === 'balloon-4.jpg', `des de la llista: ${c2.n} fotos i obre la 4a (${c2.src}), també la que no és al taulell`); await ctx.close(); }

  // 8) Molts: tope 60 amb 60 fotos (duplicant projectes) -> rajola gran, sense solapaments, temps raonable
  { const t0 = Date.now();
    const { ctx, page, errors } = await scenario(browser, '8. tope 60 amb 60 fotos', (d) => {
      d['site.json'].boardLimit = 60;
      const ps = d['projects.json'].projects; const extra = JSON.parse(JSON.stringify(ps[0]));
      const all = ps.flatMap((p) => p.photos); extra.id = 'x1'; extra.photos = Array.from({ length: 18 }, (_, k) => ({ ...all[k], board: true }));
      ps.push(extra);
    });
    const s = await state(page);
    ok(s.pieces.length === 60, `${s.pieces.length} peces`);
    ok(Math.abs(s.tileW - 3200 * Math.sqrt(60 / 42)) < 1, `rajola creix: ${Math.round(s.tileW)}x${Math.round(s.tileH)}`);
    ok(overlaps(s.pieces, s.tileW, s.tileH) === 0, 'cap peça solapada');
    ok(errors.length === 0, 'sense errors'); await ctx.close(); }

  // 9) Errors de càrrega
  for (const [name, o] of [['9a. projects.json dóna 500', { fail: 'projects.json' }], ['9b. about.json no existeix (404)', { fail: 'about.json', status: 404 }], ['9c. projects.json és JSON trencat', { fail: 'projects.json', status: 200, body: '{ "projects": [ ' }]]) {
    const { ctx, page } = await scenario(browser, name, null, o);
    const e = await page.evaluate(() => ({ view: document.body.dataset.view, msg: document.querySelector('.load-error')?.textContent, role: document.querySelector('.load-error')?.getAttribute('role'), vis: getComputedStyle(document.querySelector('.load-error') || document.body).display }));
    ok(e.view === 'error' && !!e.msg && e.role === 'alert', `missatge clar: «${e.msg}»`); await ctx.close(); }
  { const { ctx, page } = await scenario(browser, '9d. error amb el navegador en anglès', null, { fail: 'projects.json', locale: 'en-US' });
    ok((await page.evaluate(() => document.querySelector('.load-error')?.textContent)).startsWith('The content could not be loaded'), 'el missatge surt en l\'idioma del navegador'); await ctx.close(); }

  console.log(fails ? `\nERRORS: ${fails}` : '\nTOT CORRECTE');
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('SCRIPT FAILED', e); process.exit(2); });
