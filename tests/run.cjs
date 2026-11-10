// Passa tota la bateria amb una sola ordre.
//   node tests/run.cjs                                      (arrenca un servidor local sobre docs/)
//   BASE=https://usuari.github.io/web-gil node tests/run.cjs   (contra la web publicada)
// Amb BASE definit no s'arrenca cap servidor. El validador sempre treballa sobre els fitxers locals de docs/.
const { spawn } = require('node:child_process');
const path = require('node:path');
const { start } = require('./serve.cjs');

const SUITES = [
  ['validador', 'validator.cjs'],
  ['foto fixa del tauler', 'golden.cjs'],
  ['tauler i tope', 'board.cjs'],
  ['idiomes, visor i scroll', 'i18n.cjs'],
  ['redirecció /taller/', 'redirect.cjs'],
];

const run = (file, env) => new Promise((resolve) => {
  const p = spawn(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit', env });
  p.on('exit', (code) => resolve(code));
});

(async () => {
  const env = { ...process.env };
  let server = null;
  if (!env.BASE) {
    server = await start(0);
    env.BASE = `http://127.0.0.1:${server.address().port}`;
  }
  console.log(`Web a provar: ${env.BASE}\n`);
  const results = [];
  for (const [name, file] of SUITES) {
    console.log(`\n━━━━ ${name} (${file})`);
    results.push([name, await run(file, env)]);
  }
  if (server) server.close();
  console.log('\n━━━━ Resum');
  for (const [name, code] of results) console.log(`  ${code === 0 ? 'ok   ' : 'FALLA'} ${name}`);
  const failed = results.filter(([, c]) => c !== 0).length;
  console.log(failed ? `\n${failed} bateria(es) amb errors.` : '\nTot en verd.');
  process.exit(failed ? 1 : 0);
})();
