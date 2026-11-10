#!/usr/bin/env node
/*
  Valida docs/content/*.json antes de publicar. Sin dependencias.

    node tools/validate-content.mjs                  (valida docs/)
    node tools/validate-content.mjs --root otra/docs (valida otra carpeta, p. ej. para pruebas)

  Sale con código 1 si hay ERRORES (no debería publicarse). Los AVISOS no bloquean:
  son cosas a mejorar (traducciones que faltan, fotos sin usar, archivos pesados...).

  Las reglas viven en docs/assets/js/validate.mjs (función pura, compartida con el panel y el servidor).
  Este archivo solo lee el disco y muestra el resultado.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent, imageSize } from '../docs/assets/js/validate.mjs';

const args = process.argv.slice(2);
const rootArg = args.indexOf('--root') >= 0 ? args[args.indexOf('--root') + 1] : null;
const root = path.resolve(rootArg || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs'));

const docs = {};
for (const name of ['site.json', 'projects.json', 'about.json']) {
  try { docs[name] = fs.readFileSync(path.join(root, 'content', name), 'utf8'); } catch { docs[name] = null; }
}

const images = {};
const imgDir = path.join(root, 'assets', 'img');
if (fs.existsSync(imgDir)) {
  for (const e of fs.readdirSync(imgDir, { withFileTypes: true })) {
    if (!e.isFile()) continue;
    const buf = fs.readFileSync(path.join(imgDir, e.name));
    images[e.name] = { kb: Math.round(buf.length / 1024), ...imageSize(buf) };
  }
}

const { errors, warns, stats } = validateContent(docs, images);

console.log(`Contenido: ${stats.projects} proyectos, ${stats.photos} fotos`);
console.log(`Tablero:   ${stats.onBoard}/${stats.limit} fotos${stats.onBoard > stats.limit ? '  <-- SE PASA DEL TOPE' : ''}`);
for (const m of errors) console.log(`  ERROR  ${m}`);
for (const m of warns) console.log(`  AVISO  ${m}`);
console.log(errors.length ? `\n${errors.length} error(es): NO publicar hasta corregirlos.` : `\nSin errores${warns.length ? ` (${warns.length} aviso(s))` : ''}.`);
process.exit(errors.length ? 1 : 0);
