// El validador ha de detectar cada tipus de dany. Treballa sobre una còpia de docs/ a la carpeta temporal.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { REPO, DOCS, TMP } = require('./lib.cjs');
const realDocs = DOCS;
const work = path.join(TMP, 'validator-docs');
const validator = path.join(REPO, 'tools', 'validate-content.mjs');

const copy = (src, dst) => { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { const s = path.join(src, e.name), d = path.join(dst, e.name); e.isDirectory() ? copy(s, d) : fs.copyFileSync(s, d); } };
fs.rmSync(work, { recursive: true, force: true });
copy(realDocs, work);
const J = (n) => JSON.parse(fs.readFileSync(path.join(work, 'content', n), 'utf8'));
const S = (n, d) => fs.writeFileSync(path.join(work, 'content', n), JSON.stringify(d, null, 2));
const run = () => { const r = spawnSync('node', [validator, '--root', work], { encoding: 'utf8' }); return { code: r.status, out: r.stdout }; };

let fails = 0;
const expect = (name, cond, extra = '') => { if (!cond) fails++; console.log((cond ? '  ok   ' : '  FAIL ') + name + extra); };

// baseline
let r = run(); expect('contenido intacto: sin errores (exit 0)', r.code === 0);

// 1. más fotos marcadas que el tope
let s = J('site.json'); s.boardLimit = 40; S('site.json', s);
r = run(); expect('tope 40 con 42 marcadas -> ERROR y exit 1', r.code === 1 && /hay 42 fotos marcadas y el tope es 40\. Quita 2/.test(r.out));
s.boardLimit = 42; S('site.json', s);

// 2-7: varios daños a la vez, cada uno con su mensaje
let p = J('projects.json');
p.projects[0].photos[0].file = 'no-existe.jpg';                 // foto inexistente
p.projects[0].photos[1].w = 999;                                // medidas que no cuadran
p.projects[1].photos[0].alt.ca = '';                            // alt vacío
p.projects[1].category = 'pintura';                             // categoría inexistente
p.projects[2].id = 'balloon';                                   // id duplicado
p.projects[3].photos[0].board = 'yes';                          // board no booleano
p.projects[4].title = { ca: 'FARS', es: '', en: '' };           // sin traducir: solo aviso
p.projects[4].photos[1].boardSize = 5000;                       // fuera de rango: aviso
S('projects.json', p);
fs.writeFileSync(path.join(work, 'assets', 'img', 'huerfana.jpg'), fs.readFileSync(path.join(work, 'assets', 'img', 'balloon-1.jpg')));  // sin usar: aviso
r = run();
console.log('\n  --- salida con daños ---\n' + r.out.split('\n').map((l) => '  | ' + l).join('\n'));
expect('exit 1 con errores', r.code === 1);
const has = (re) => re.test(r.out);
expect('detecta foto inexistente', has(/ERROR.*no-existe\.jpg no existe/));
expect('detecta medidas que no cuadran', has(/ERROR.*mide 1090x726 px pero los datos dicen 999x726/));
expect('detecta alt vacío en catalán', has(/ERROR.*alt: falta el texto en catalán/));
expect('detecta categoría inexistente', has(/ERROR.*categoría "pintura" no existe/));
expect('detecta id repetido', has(/ERROR.*id repetido/));
expect('detecta board no booleano', has(/ERROR.*"board" debe ser true o false/));
expect('traducción que falta = solo AVISO (no bloquea)', has(/AVISO.*sin traducir al castellano/) && !has(/ERROR.*sin traducir/));
expect('boardSize fuera de rango = AVISO', has(/AVISO.*boardSize/));
expect('imagen huérfana = AVISO', has(/AVISO.*sin usar.*huerfana\.jpg/));

// 8. JSON roto
fs.writeFileSync(path.join(work, 'content', 'about.json'), '{ "name": ');
r = run(); expect('JSON roto -> ERROR claro', r.code === 1 && /about\.json: JSON no válido/.test(r.out));

// 9. archivo ausente
fs.rmSync(path.join(work, 'content', 'site.json'));
r = run(); expect('archivo ausente -> ERROR claro', /site\.json: no existe/.test(r.out));

// 10. Ús pur (com el panell i el servidor): objectes i Uint8Array, sense fs dins de la funció
(async () => {
  console.log('\n  --- funció pura ---');
  const { validateContent, imageSize } = await import(require('url').pathToFileURL(path.join(realDocs, 'assets', 'js', 'validate.mjs')).href);
  const fsrc = fs.readFileSync(path.join(realDocs, 'assets', 'js', 'validate.mjs'), 'utf8');
  expect('validate.mjs no importa res (ni fs ni path)', !/^\s*import\s/m.test(fsrc) && !/\brequire\(/.test(fsrc));
  const docs = {}, images = {};
  for (const n of ['site.json', 'projects.json', 'about.json']) docs[n] = JSON.parse(fs.readFileSync(path.join(realDocs, 'content', n), 'utf8'));
  for (const f of fs.readdirSync(path.join(realDocs, 'assets', 'img'))) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(realDocs, 'assets', 'img', f)));
    images[f] = { kb: Math.round(bytes.length / 1024), ...imageSize(bytes) };
  }
  let v = validateContent(docs, images);
  expect('objectes + Uint8Array: sense errors', v.errors.length === 0 && v.stats.onBoard === 42 && v.stats.photos === 42, ` (${v.stats.photos} fotos, ${v.stats.onBoard} al tauler)`);
  v = validateContent({ ...docs, 'about.json': null }, images);
  expect('un document que falta (null) -> ERROR', v.errors.some((e) => /about\.json: no existe/.test(e)));
  v = validateContent({ ...docs, 'projects.json': '{ "projects": [ ' }, images);
  expect('JSON en text i trencat -> ERROR', v.errors.some((e) => /projects\.json: JSON no válido/.test(e)));
  v = validateContent(docs, {});
  expect('sense cap imatge disponible -> errors de "no existe", sense excepció', v.errors.length >= 42 && v.errors.every((e) => /no existe/.test(e)));
  expect('imageSize amb dades que no són imatge -> null', imageSize(new Uint8Array([1, 2, 3, 4])) === null);

  console.log(fails ? `\n${fails} FALLOS` : '\nEL VALIDADOR DETECTA TODO LO ESPERADO');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('SCRIPT FAILED', e); process.exit(2); });
