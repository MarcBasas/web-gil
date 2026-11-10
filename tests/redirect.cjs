// L'adreça antiga /taller/ ha de portar a l'arrel conservant ?lang= i #.
const { BASE: B, launch } = require('./lib.cjs');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
(async () => {
  const browser = await launch();
  const check = async (from, expectPath, expectLang) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ca-ES' });
    const page = await ctx.newPage();
    const bad = [];
    page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
    page.on('pageerror', (e) => bad.push(e.message));
    await page.goto(B + from, { waitUntil: 'load' });
    await page.waitForTimeout(2000);
    const u = new URL(page.url()); const basePath = new URL(B + '/').pathname; u.pathname = '/' + u.pathname.slice(basePath.length);
    const s = await page.evaluate(() => ({ lang: document.documentElement.lang, pieces: document.querySelectorAll('#layer-main .tile:first-child .piece').length }));
    ok(u.pathname === expectPath, `${from}  ->  ${u.pathname}${u.search}${u.hash}`);
    ok(s.pieces === 42, 'la web carga (42 obres al taulell)');
    if (expectLang) ok(s.lang === expectLang, `idioma conservat: ${s.lang}`);
    ok(bad.length === 0, bad.length ? 'ERRORS: ' + bad.join(' | ') : 'cap 404 ni error');
    await ctx.close();
  };
  console.log('\n[arrel]');            await check('/', '/', 'ca');
  console.log('\n[/taller/ antic]');   await check('/taller/', '/');
  console.log('\n[/taller/?lang=es]'); await check('/taller/?lang=es', '/', 'es');
  console.log('\n[/taller/?lang=en#x]'); await check('/taller/?lang=en#x', '/', 'en');
  console.log(fails ? `\nERRORS: ${fails}` : '\nTOT CORRECTE');
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
