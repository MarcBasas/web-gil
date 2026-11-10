// Idiomes (ca, es, en), visor, «Sobre mi», scroll propi de la llista i mòbil. Les captures van a la carpeta temporal.
const path = require('path');
const { BASE, TMP, launch } = require('./lib.cjs');
const out = process.argv[2] || path.join(TMP, 'i18n');
const URL = BASE + '/';
let fails = 0;
const ok = (cond, msg) => { if (!cond) fails++; console.log((cond ? '  ok   ' : '  FAIL ') + msg); };

async function open(browser, opts = {}, url = URL) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`[console.${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`[requestfailed] ${r.url()}`));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  return { ctx, page, problems };
}

const snapshot = (page) => page.evaluate(() => ({
  lang: document.documentElement.lang,
  title: document.title,
  about: document.getElementById('open-about').textContent,
  contact: document.querySelector('.ui__nav a').textContent,
  hint: document.getElementById('hint').textContent,
  filters: [...document.querySelectorAll('#filters button')].map((b) => b.textContent),
  toggle: document.getElementById('viewtoggle').textContent,
  pressed: [...document.querySelectorAll('.langs button')].map((b) => b.getAttribute('aria-pressed')).join(','),
  worldAria: document.getElementById('world').getAttribute('aria-label'),
  skip: document.querySelector('.skip-link').textContent,
  alts: [...document.querySelectorAll('#layer-main .tile:first-child button.piece img')].map((i) => i.alt),
  caps: [...document.querySelectorAll('#layer-main .tile:first-child button.piece .piece__cap')].map((c) => c.textContent),
  listTitles: [...document.querySelectorAll('#llista h2')].map((h) => h.textContent),
  listTexts: [...document.querySelectorAll('#llista .list__head p:not(.meta)')].map((h) => h.textContent),
  aboutText: document.getElementById('about').innerText,
  aboutAlt: document.querySelector('#about figure img').alt,
}));

(async () => {
  const browser = await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });

  console.log('\n[1] Idioma inicial segons el navegador');
  for (const [loc, want] of [['es-ES', 'es'], ['ca-ES', 'ca'], ['en-US', 'en'], ['fr-FR', 'en'], ['de-DE', 'en']]) {
    const { ctx, page, problems } = await open(browser, { locale: loc });
    const s = await snapshot(page);
    ok(s.lang === want, `${loc} -> html lang="${s.lang}" (esperat ${want})`);
    if (problems.length) { fails++; console.log('  FAIL problemes:', problems.join(' | ')); }
    await ctx.close();
  }

  console.log('\n[2] ?lang= mana sobre el navegador; i la tria es recorda');
  {
    const { ctx, page } = await open(browser, { locale: 'es-ES' }, URL + '?lang=en');
    ok((await snapshot(page)).lang === 'en', '?lang=en amb navegador es -> en');
    await page.click('.langs [data-lang="ca"]'); await page.waitForTimeout(300);
    await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(1500);
    ok((await snapshot(page)).lang === 'ca', 'després de triar cat i recarregar sense ?lang -> es queda en ca');
    await ctx.close();
  }

  console.log('\n[3] Canvi d\'idioma real (ca -> es -> en), sense restes de català');
  const { ctx, page, problems } = await open(browser, { locale: 'ca-ES' });
  const ca = await snapshot(page);
  ok(ca.lang === 'ca' && ca.about === 'Sobre mi' && ca.toggle === 'Llista', 'base catalana correcta');
  ok(ca.pressed === 'true,false,false', 'cat marcat com a actiu (aria-pressed)');
  const state = { ca };
  for (const code of ['es', 'en']) {
    await page.click(`.langs [data-lang="${code}"]`);
    await page.waitForTimeout(500);
    const s = await snapshot(page);
    state[code] = s;
    console.log(`  -- ${code}: html=${s.lang} | title="${s.title}" | about="${s.about}" contact="${s.contact}" hint="${s.hint}" filters=[${s.filters.join(' / ')}] toggle="${s.toggle}"`);
    ok(s.lang === code, `html lang = ${code}`);
    ok(s.pressed === (code === 'es' ? 'false,true,false' : 'false,false,true'), 'botó actiu correcte');
    ok(s.title !== ca.title || code === 'es', 'títol de la pàgina canviat');
    for (const k of ['about', 'contact', 'hint', 'toggle', 'worldAria', 'skip']) ok(s[k] !== ca[k], `${k} traduït`);
    ok(s.filters.every((f, i) => i === 3 || f !== ca.filters[i]), 'filtres traduïts (FARS es manté)');
    ok(s.alts.length > 0 && s.alts.every((a, i) => a !== ca.alts[i]), `${s.alts.length} alts de peces traduïts`);
    ok(s.listTexts.every((a, i) => a !== ca.listTexts[i]), 'descripcions de la llista traduïdes');
    ok(s.aboutText !== ca.aboutText && s.aboutAlt !== ca.aboutAlt, '«Sobre mi» (bio, CV, alt del retrat) traduït');
    ok(!/Formació(?![a-z])|Experiència|Tanca/.test(s.aboutText), '«Sobre mi» sense capçaleres en català');
  }
  // Paraules típiques del català que no haurien de sortir en es/en
  const rastres = /\b(amb|dels|els|les|aquesta|també|projecte|instal·lació|escenografia|enllaç)\b/i;
  for (const code of ['es', 'en']) {
    const t = [state[code].aboutText, ...state[code].alts, ...state[code].listTexts].join(' ');
    const m = t.match(rastres);
    ok(!m, `${code}: cap paraula catalana detectada${m ? ' -> ' + m[0] : ''}`);
  }

  console.log('\n[4] Visor i «Sobre mi» a cada idioma');
  for (const code of ['en', 'es', 'ca']) {
    await page.click(`.langs [data-lang="${code}"]`); await page.waitForTimeout(400);
    const tgt = await page.evaluate(() => {
      let best = null, bd = 1e9;
      document.querySelectorAll('#layer-main .piece:not(.is-dim)').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 100 || r.left < 60 || r.right > innerWidth - 60 || r.top < 110 || r.bottom > innerHeight - 140) return;
        const d = Math.hypot(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2);
        if (d < bd) { bd = d; best = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
      });
      return best;
    });
    await page.mouse.click(tgt.x, tgt.y); await page.waitForTimeout(900);
    const v = await page.evaluate(() => ({ aria: document.querySelector('dialog.viewer').getAttribute('aria-label'), btns: [...document.querySelectorAll('.viewer__nav button')].map((b) => b.textContent), title: document.querySelector('.viewer__title').textContent, text: document.querySelector('.viewer__text').textContent.slice(0, 50) }));
    console.log(`  ${code}: visor aria="${v.aria}" botons=[${v.btns.join(' / ')}] títol="${v.title}"`);
    const want = { ca: ['Anterior', 'Següent', 'Tanca'], es: ['Anterior', 'Siguiente', 'Cerrar'], en: ['Previous', 'Next', 'Close'] }[code];
    ok(v.btns.join() === want.join(), `visor en ${code}`);
    if (code === 'en') await page.screenshot({ path: `${out}_viewer_en.png` });
    await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  }

  console.log('\n[5] Res es belluga en passar de taulell a llista (amb scrollbars reals)');
  await page.click('.langs [data-lang="es"]'); await page.waitForTimeout(400);
  const rects = () => page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.right * 10) / 10, Math.round(b.top * 10) / 10]; };
    return {
      brand: r(document.getElementById('home')), about: r(document.getElementById('open-about')), contact: r(document.querySelector('.ui__nav a')),
      toggle: r(document.getElementById('viewtoggle')), cat: r(document.querySelector('.langs [data-lang="ca"]')), en: r(document.querySelector('.langs [data-lang="en"]')),
      clientWidth: document.documentElement.clientWidth, innerWidth,
    };
  });
  const canvas = await rects();
  await page.screenshot({ path: `${out}_canvas_es.png` });
  await page.click('#viewtoggle'); await page.waitForTimeout(600);
  const list = await rects();
  const sb = await page.evaluate(() => { const l = document.getElementById('llista'); return { sbw: l.offsetWidth - l.clientWidth, cssVar: getComputedStyle(document.documentElement).getPropertyValue('--sbw'), color: getComputedStyle(l).scrollbarColor, width: getComputedStyle(l).scrollbarWidth, bodyOverflow: getComputedStyle(document.body).overflow, scrollable: l.scrollHeight > l.clientHeight }; });
  console.log('  scrollbar:', JSON.stringify(sb));
  ok(await page.evaluate(() => document.getElementById('viewtoggle').textContent) === 'Tablero', 'a la llista: etiqueta = Tablero (es)');
  for (const k of ['brand', 'about', 'contact', 'toggle', 'cat', 'en']) ok(JSON.stringify(canvas[k]) === JSON.stringify(list[k]), `${k} no es belluga: ${JSON.stringify(canvas[k])} -> ${JSON.stringify(list[k])}`);
  ok(canvas.clientWidth === list.clientWidth && list.clientWidth === list.innerWidth, `amplada de la pàgina intacta (${canvas.clientWidth} -> ${list.clientWidth})`);
  ok(sb.sbw > 0 && sb.scrollable, `la llista té barra pròpia (${sb.sbw}px) i fa scroll`);
  ok(sb.sbw === 12, `barra de 12px (zona d'agafar) i sense fletxes: ocupa ${sb.sbw}px`);
  await page.screenshot({ path: `${out}_list_es_top.png` });
  await page.evaluate(() => { document.getElementById('llista').scrollTop = 700; }); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}_list_es_mid.png` });
  const tecla = await page.evaluate(() => document.activeElement.id);
  ok(tecla === 'llista', 'la llista té el focus (les tecles desplacen)');
  await page.keyboard.press('PageDown'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.getElementById('llista').scrollTop) > 700, 'RePàg desplaça la llista');
  await page.click('#viewtoggle'); await page.waitForTimeout(500);
  const back = await rects();
  ok(JSON.stringify(back.about) === JSON.stringify(canvas.about), 'tornant al taulell tot queda igual');
  ok(await page.evaluate(() => document.getElementById('viewtoggle').textContent) === 'Lista', 'de nou al tablero: etiqueta = Lista (es)');

  console.log('\n[6] «Sobre mi» amb scroll taronja');
  await page.click('#open-about'); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}_about_es.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  console.log(problems.length ? '\nPROBLEMES (consola/xarxa):\n' + [...new Set(problems)].join('\n') : '\nCap avís ni error a la consola (inclou advertències de traducció que falten)');
  if (problems.length) fails++;
  await ctx.close();

  console.log('\n[7] Mòbil');
  {
    const { ctx, page, problems } = await open(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ca-ES' });
    await page.screenshot({ path: `${out}_m_start.png` });
    await page.click('.langs [data-lang="en"]'); await page.waitForTimeout(400);
    await page.click('#viewtoggle'); await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}_m_list_en.png` });
    const w = await page.evaluate(() => [document.documentElement.clientWidth, innerWidth]);
    ok(w[0] === w[1], `mòbil: amplada intacta ${w}`);
    if (problems.length) { fails++; console.log(problems.join(' | ')); }
    await ctx.close();
  }

  console.log(`\n${fails ? 'ERRORS: ' + fails : 'TOT CORRECTE'}`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('SCRIPT FAILED', e); process.exit(2); });
