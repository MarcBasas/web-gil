# Pruebas de la web de Gil

Solo para desarrollo: la web no depende de esta carpeta. Única dependencia: `playwright-core`, que usa el Edge o el Chrome ya instalado (si no lo encuentra, `CHROME_PATH=ruta\al\navegador`).

```
cd tests && npm install          # una sola vez
node tests/run.cjs               # todo, contra un servidor local sobre docs/
BASE=https://marcbasas.github.io/web-gil node tests/run.cjs   # todo, contra la web publicada
npx wrangler@4 dev               # en otra terminal: la web + la función en http://localhost:8787
BASE=http://127.0.0.1:8787 node tests/run.cjs                  # todo, contra wrangler dev
```

| Archivo | Qué comprueba |
|---|---|
| `validator.cjs` | El validador detecta cada tipo de daño (con el mensaje esperado) y la función pura funciona con objetos y `Uint8Array`, sin disco. |
| `golden.cjs` | **Foto fija** del tablero en cat, es y en: textos, posiciones al píxel, imágenes, stickers y lista. Falla si algo cambia. |
| `board.cjs` | Tope de fotos, pocas fotos, ninguna marcada, categorías, proyecto nuevo, visor, errores de carga. |
| `i18n.cjs` | Idioma inicial y cambio de idioma, visor, «Sobre mí», scroll propio de la lista y móvil. |
| `redirect.cjs` | La dirección antigua `/taller/` lleva a la raíz conservando `?lang=` y `#`. |

`golden.cjs` compara con `tests/golden/*.json`. Si el contenido o el diseño cambian **a propósito** (por ejemplo, Gil edita una foto), la foto fija ya no coincide: se revisa la diferencia y, si es lo esperado, `node tests/golden.cjs --update`.

`serve.cjs` es el servidor estático de `docs/` (`node tests/serve.cjs [puerto]`, por defecto 8137). Las capturas y copias temporales van a la carpeta temporal del sistema, no al repo.
