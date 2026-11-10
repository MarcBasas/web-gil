# Plan: gestor de contenido para Gil

*Estado a 9 de noviembre de 2026: **plan, sin construir** (solo existe la fase 1 de [ACUERDOS.md](ACUERDOS.md#6-panel-para-que-gil-edite-por-su-cuenta): los datos en JSON y el validador). Escrito con el método de `/ponytail` (lo más perezoso que funcione de verdad) y con `/clean` como compuerta de calidad, adaptada a este repo (§7). Cómo usar esas dos skills aquí: §11.*

## 0. Resumen

- **Qué:** una página web pequeña donde Gil edita «Sobre mí», crea y edita proyectos y fotos, y elige las fotos del tablero hasta el tope (hoy 42), sin pasar por Marc.
- **Cómo, en una frase:** una página estática (`/admin/`) y una función del mismo sitio que valida los cambios y los publica como **un solo commit** en GitHub. El login lo hace Cloudflare Access (ninguna línea de autenticación propia) y las fotos se reducen en el navegador (ninguna librería de imágenes).
- **Condición de orden (decidida el 10 de noviembre de 2026):** se construye y se prueba **todo en local** (`localhost` cumple el mismo origen). Solo cuando funcione en local se migra a Cloudflare, plan gratuito, y se verifica allí lo que en local no se puede probar (§4).
- **No se construye todavía:** primero tiene que cumplirse el disparador del §1.

## 1. ¿Hace falta? (`/ponytail`, peldaño 1)

Hoy Gil manda el contenido y Marc edita `docs/content/*.json` y pasa el validador. Funciona y cuesta cero.

**El panel merece la pena si se cumple alguno de estos disparadores:**

- Gil quiere cambiar contenido más o menos una vez al mes y no quiere esperar a Marc.
- Marc deja de ser un cuello de botella aceptable (por ejemplo, cuando Gil lo use profesionalmente).

**Alternativa aún más perezosa, que hay que descartar con conocimiento de causa:** un CMS ya hecho (Pages CMS o Sveltia) más una validación automática al publicar. Cubre más o menos el 80 %. Falla en tres cosas:

1. **El tope de fotos sin contador:** Gil descubriría que se pasó al guardar, no mientras elige.
2. **Fotos sin reducir:** los originales a máxima resolución acabarían en el repositorio.
3. **Listas anidadas con tres idiomas:** el soporte multiidioma de Decap no las gestiona bien; en los demás no está comprobado.

> **Omitido:** el panel entero, hasta el disparador. **Reconsiderar la alternativa del CMS** si la fase 1 del §6 (el spike) falla o el panel resulta demasiado caro.

## 2. Lo que el panel debe cumplir (ya acordado)

- Tres espacios: **Sobre mí**, **Proyectos** (crear, editar, ordenar, borrar, y fotos) y **Tablero** (todas las fotos en cuadrícula, clic para marcar, contador «n/42», bloqueo al llegar al tope).
- **Lista = todo, sin límite. Tablero = solo lo marcado, hasta `boardLimit`** (en `site.json`).
- **Los stickers no se editan.**
- Cada texto en cat, es y en; el catalán es obligatorio y lo que falte se ve en catalán.
- Gil **no necesita cuenta de GitHub**.
- Si algo no valida, **no se publica** y la web sigue como estaba.

## 3. Diseño perezoso, peldaño a peldaño

Orden de la escalera de `/ponytail`: ¿hace falta?, ¿ya existe en el repo?, ¿lo hace la plataforma?, ¿una dependencia que ya tenemos?, y solo entonces código mínimo.

| Necesidad | Lo más perezoso que funciona | Omitido → añadir cuando |
|---|---|---|
| **Login** | Cloudflare Access con código al correo (es configuración, no código). La función valida el JWT con ~30 líneas de WebCrypto contra las claves públicas del equipo (`<equipo>.cloudflareaccess.com/cdn-cgi/access/certs`, que rotan: no se guardan fijas). | Usuarios, contraseñas propias o roles → cuando haya más de un editor. |
| **Base de datos** | El propio repositorio: los tres JSON. | Una BD → nunca, con unos 6 proyectos. |
| **Backend** | Una función del mismo sitio. Sin framework ni Octokit: `fetch` a la API de GitHub. | Un framework → cuando haya más de ~6 rutas. |
| **Publicar** | Un guardado = **un commit atómico** (API Git Data: blobs → árbol → commit → rama). Deshacer pasa a ser revertir un commit. | La API Contents, archivo a archivo, es más simple pero puede dejar estados a medias (el JSON apuntando a una foto que aún no existe) y lanza varios despliegues. Solo si el atómico se complica. |
| **Fotos** | Reducirlas en el navegador con `createImageBitmap` y `<canvas>` a JPEG de unos 2000 px. Las medidas `w`/`h` salen de ahí. | `sharp` o un proceso en GitHub Actions → cuando se midan problemas de rendimiento o hagan falta AVIF y varios tamaños. |
| **Interfaz** | HTML, CSS y JS nativos, sin framework ni compilación: `<form>`, `<dialog>`, `<details>`, botones ↑↓ para ordenar. Se reutilizan `base.css`, las variables de `taller.css` y el patrón de miniaturas de la vista Lista. | Arrastrar y soltar o un framework → cuando ordenar con ↑↓ moleste a Gil. |
| **Validación** | **Una sola función pura**, extraída de `tools/validate-content.mjs`, que usan la línea de comandos, el panel y el servidor. | Esquemas JSON o Zod → no, no compensa. |
| **Conflictos** | Comparar el SHA de cada JSON que Gil cargó con el actual. Si difiere, error 409 y «recarga». | Fusión automática de cambios → cuando dos personas editen a la vez. |
| **Deshacer** | Git: Marc revierte el commit. | Botón «Deshacer último cambio» → cuando Marc tenga que revertir a mano dos veces. |
| **Vista previa** | Ninguna: guardar es publicar. | Borradores en una rama → si Gil lo pide o tras el primer susto. |
| **Idioma del panel** | Solo catalán. | es / en → si entra otro editor. |
| **Stickers** | No editables (acordado). | Nunca. |
| **Caché** | Cabecera `Cache-Control` corta para `content/*.json` en el hosting. | Nombres de archivo versionados → si la caché molesta. |

En el código, cada simplificación con un techo conocido lleva un comentario `ponytail:` con ese techo y el camino de mejora.

## 4. Hosting: primero en local, después Cloudflare (plan gratuito)

El panel, la API y el login deben estar en el **mismo origen**. Con el panel en GitHub Pages y la función en otro dominio, la cookie de Access sería de terceros y los navegadores las bloquean cada vez más (**hipótesis sin verificar**). Decisión de Marc (10 de noviembre de 2026):

1. **Se construye y se prueba todo en local**, con el mismo runtime que Cloudflare (`wrangler`, que emula la función y sirve `docs/` en un solo origen). **Hecho y comprobado el 10 de noviembre de 2026:** `wrangler.jsonc` + `worker/index.mjs` (Workers con Static Assets). `npx wrangler@4 dev` sirve `docs/` y `/api/*` en `http://localhost:8787`, y la batería entera pasa en verde contra él. La documentación oficial describe cómo servir una carpeta estática y una API en el mismo Worker, pero **no confirma** que Pages esté en desuso ni que Cloudflare recomiende Workers para proyectos nuevos (eso venía de blogs). Se eligió Workers porque está documentado y lo cubre todo.
2. **Después se migra a Cloudflare** (ver ACUERDOS.md §7) y se verifica en el sitio real lo que en local no existe: Access y su JWT, y los límites del plan gratuito.

**Diseño para poder probar en local sin tocar producción:**

- **Login:** en local no hay Access. La función se salta la validación del JWT solo si existe `DEV_AUTH_BYPASS=1` **y** la petición viene de `localhost`. Esa variable vive en `.dev.vars` (fuera del repo), nunca en la configuración de producción. Se prueba que sin ella la función rechaza.
- **Publicar:** la función lee `GITHUB_REPO` y `GITHUB_BRANCH` de variables. En local apuntan a un **repositorio o rama de pruebas desechable**, nunca a `main`. Sin capa de abstracción: es la misma ruta de código que en producción.
- **Lo que queda sin verificar hasta migrar:** el JWT real de Access, que Access se pueda acotar a `/admin` y `/api`, el cierre del acceso directo por `workers.dev`, y los límites de subpeticiones del plan gratuito.

**Vercel complica esto:** no tiene un equivalente gratuito de Access, así que habría que escribir un login propio (enlace mágico por correo, por ejemplo). Es más código y más superficie de seguridad. Es un punto más a favor de Cloudflare, además de que el plan gratuito de Vercel es solo para uso no comercial.

**Lo que dice la documentación de Cloudflare** (comprobado en una búsqueda): una función detrás de Access **debe validar el JWT** de la cabecera `Cf-Access-Jwt-Assertion` (emisor, audiencia y caducidad). Proteger solo en el borde no basta, y conviene cerrar el acceso directo por `*.pages.dev` o `*.workers.dev`.
**Documentado (10 de noviembre de 2026):** Access se puede aplicar a un nombre de host o a una ruta de un Worker; la doc recomienda validar la cabecera `Cf-Access-Jwt-Assertion` (no la cookie) comprobando emisor (`iss`) y audiencia (`aud`); la caducidad (`exp`) la validamos nosotros. Hay también Access a nivel de Worker (`ctx.access`), pero protege **todas** las rutas del Worker, incluida la web pública, así que no sirve aquí. Límites del plan gratuito: 100.000 peticiones al día, **50 subpeticiones por invocación**, **10 ms de CPU** por petición (la espera de red no cuenta) y los archivos estáticos son gratis.
**Sin verificar:** que Access (o su plan gratuito) permita acotar justo `/admin` y `/api` en este caso, y si cerrar el acceso directo por `workers.dev` hace falta o ya viene cubierto (la doc no lo dice). Se comprueba en la fase 4.

## 5. Flujo de un guardado

```
Navegador (Gil)                  Función (mismo sitio)               GitHub
  |  código al correo ──────────► Access (en el borde)
  |  GET /api/content ──────────► valida JWT ─► lee 3 JSON + SHAs ──►
  |  ◄──────────── JSON + SHAs
  |  (edita; reduce fotos con canvas)
  |  POST /api/save ────────────► valida JWT
  |    {JSON, fotos, SHAs}        valida el contenido (función pura única)
  |                               compara SHAs (409 si cambiaron)
  |                               blobs ─► árbol ─► commit ─► rama ───► main
  |  ◄──────────── 200 {commit}                                       |
  |                                           el hosting republica (1-2 min) ◄┘
```

## 6. Fases

Cada fase es útil por sí sola y tiene un criterio de «hecha» y una compuerta (§7).

**Fase 0: prerrequisitos (sin panel)**

- ✅ **Versionar la batería de pruebas** (hecho el 10 de noviembre de 2026). Vive en `tests/`: la foto fija del tablero (la que prueba que no cambia nada), los escenarios del tablero y el tope, los idiomas y el scroll, la redirección y el validador. Única dependencia de desarrollo: `playwright-core`, que usa el Edge o Chrome ya instalado. El `package.json` está dentro de `tests/`, no en la raíz. Ver `tests/README.md`.
- ✅ **Extraer la validación** a una función pura (hecho): `docs/assets/js/validate.mjs` (sin `fs`, `path` ni `Buffer`; vive en `docs/` porque el panel la importará desde el navegador). `tools/validate-content.mjs` quedó como envoltorio que lee el disco. La salida es idéntica byte a byte a la anterior.
- ✅ **Montar el entorno local** (hecho, §4): `wrangler` como herramienta de desarrollo (se ejecuta con `npx wrangler@4 dev`, sin `package.json` ni dependencia de producción) sirviendo `docs/` y la función en un solo origen.
- ✅ *Hecha cuando:* un solo comando pasa todas las pruebas en local (`node tests/run.cjs`; también `BASE=http://127.0.0.1:8787 node tests/run.cjs` contra `wrangler dev`). **Fase 0 completa.**

**Fase 1: spike de una sesión, sin interfaz, en local**

- Una función que lee y escribe **un cambio trivial** (por ejemplo `portfolioYear`) como commit en el repositorio o rama **de pruebas**.
- *Hecha cuando:* el cambio llega como commit; el conflicto de SHA devuelve 409; y **sin `DEV_AUTH_BYPASS` se rechaza**.
- Lo de Access (JWT real, acotado a `/admin` y `/api`) no se puede probar aquí: es la fase 4. **Si allí falla**, se replantea con la alternativa del CMS (§1).

**Fase 2: panel v1, una página con tres secciones**

- **Sobre mí:** biografía, estudios y experiencia (añadir, quitar, ↑↓), en tres idiomas.
- **Proyectos:** crear, editar, ordenar y borrar. Fotos: subir (reducidas en el navegador), quitar, ↑↓, y texto alternativo (catalán obligatorio, los otros opcionales).
- **Tablero:** cuadrícula con todas las fotos, clic para marcar, contador «n/42», bloqueo al llegar al tope, filtro por proyecto.
- **Estados** de cada pantalla: cargando, vacío, error, guardando, «publicando…», guardado y conflicto.
- *Hecha cuando:* Gil, sin ayuda, (a) añade una experiencia, (b) crea un proyecto con 3 fotos y (c) cambia 5 fotos del tablero.

**Fase 3: endurecer**

- Validación del servidor idéntica a la del panel, con mensajes claros.
- Límites de tamaño y de número de fotos por guardado.
- Pruebas de abuso: JSON manipulado a mano, más de 42 marcadas, una ruta con `..`, un archivo que dice ser JPEG y no lo es, una imagen enorme.
- Recordatorio de la caducidad del token de GitHub.
- Una guía de una página para Gil, en catalán.

**Fase 4: migrar a Cloudflare y activar Access**

- Migrar el sitio (ACUERDOS.md §7), configurar Access sobre `/admin` y `/api`, cerrar el acceso directo por `workers.dev` o `pages.dev`, y poner secretos y variables de producción (sin `DEV_AUTH_BYPASS`).
- *Hecha cuando:* alguien entra con el código al correo, cambia un campo y se publica; el JWT se valida; **sin sesión se rechaza**; y se repiten los guardados de 20 y 40 fotos contra los límites reales (§9).
- Si Access no se deja acotar a esas rutas, se replantea con la alternativa del CMS (§1).

**Fase 5: solo lo que se pida** (la columna «Omitido» del §3).

## 7. Compuerta `/clean`, adaptada a este repo

`/clean` está escrita para Aurea (`pnpm`, `biome`, `react-doctor`, Prisma, `next-intl`, `knip`, el escáner `scan.mjs`, reglas de React y Next). **Nada de eso aplica aquí.** Lo que sí se conserva es la pasada de «listo para producción», que en este repo es:

1. **Ponytail al máximo** sobre cada pieza nueva: ¿hace falta?, ¿ya existe aquí?, ¿lo cubre la plataforma?
2. **DRY:** una sola validación, un solo `esc`, los estilos base ya existentes. Nada paralelo.
3. **Borrar:** código y archivos huérfanos (`works.js` y Paper y Sala si se retiran), claves de interfaz sin uso, trazas de depuración, TODOs viejos.
4. **Comentarios:** sin banners ni narración; sí el porqué y los `ponytail:` con su techo. Los comentarios del código del sitio van en catalán (estilo local); los documentos, en castellano.
5. **Producción:**
   - Validar **siempre en el servidor**.
   - Secretos solo en variables de la función, nunca en el repo ni en el navegador.
   - Estados de vacío, error y carga.
   - Accesibilidad básica: etiquetas, foco y teclado.
   - Ninguna dependencia nueva sin justificarla.
6. **Verificar:**
   - El validador sin errores.
   - La batería de pruebas en verde.
   - La foto fija **idéntica**, cuando la fase no deba cambiar el tablero.
   - Una prueba en navegador real, sin errores de consola ni 404.
7. **Informe:** qué se recortó, qué se mantuvo y por qué, y qué queda para que Marc decida.

## 8. Lo que no se simplifica

Aunque todo lo demás se recorte: la validación en el servidor, la autenticación y la validación del JWT, los secretos fuera del repo, los límites de tamaño, la accesibilidad y la comprobación de versión que evita pisar cambios ajenos.

## 9. Riesgos y verificaciones pendientes

| Qué | Cómo se comprueba | Verificado |
|---|---|---|
| Access acotado a `/admin` y `/api` en el mismo dominio, y acceso directo por `workers.dev` o `pages.dev` cerrado | Fase 4 (solo se puede probar tras migrar) | No |
| Límite documentado de **50 subpeticiones** por invocación, frente a las fotos de un guardado: cada foto es una llamada a GitHub y el resto del commit son unas 6 más (estimación), así que el techo teórico son unas 44 fotos. Además, **10 ms de CPU**: decodificar base64 y validar muchas fotos puede no caber | Probar en Cloudflare real con 20 y con 40 fotos (en `wrangler dev` no se aplica el límite de CPU); si no cabe, guardar por lotes | Límites leídos en la doc; **prueba real pendiente** |
| Permisos exactos del token de GitHub (acceso a un solo repo, escritura de contenido) y su caducidad | Documentación de GitHub y prueba | No |
| Fotos de móvil en HEIC: el navegador puede no decodificarlas | Probar con el móvil de Gil | No |
| Peso final por foto (objetivo: menos de ~500 KB) y tiempo de subida con su conexión | Prueba real | No |
| Caché de los JSON tras un guardado | Medir cuánto tardan los cambios en verse | No |
| Que todo funcione igual con el repositorio **privado** | Prueba tras migrar | No |

## 10. Decisiones pendientes

- ¿Se cumple ya el disparador del §1? ¿Cuántas veces al mes querrá editar Gil?
- ~~**Hosting:**~~ **Decidido (10 de noviembre de 2026):** todo en local primero; después Cloudflare, plan gratuito. Queda por confirmar en sus términos oficiales el uso comercial y los repositorios privados.
- ¿El panel solo en catalán? ¿Prefiere Gil otro idioma?
- ¿Escribirá Gil el castellano y el inglés, o solo el catalán y los revisamos nosotros?
- ¿Se borran Paper y Sala antes de empezar?
- Cómo activar `/ponytail` y `/clean` en este repo (§11).

## 11. Cómo usar `/ponytail` y `/clean` aquí

Las dos viven en el proyecto Aurea (`...\Aurea\aurea.gg\.claude\skills\`). El archivo `Web Gil\.claude\skills.lnk` apunta allí, pero Claude Code no carga un acceso directo: **no están activas en este repo.**

- **`/ponytail`** es genérica (alguna referencia a shadcn no aplica). Se puede copiar a `~/.claude/skills/ponytail`, a nivel de usuario, para usarla en cualquier proyecto.
- **`/clean`** es específica de Aurea: no conviene copiarla tal cual. La opción es escribir una versión breve para este repo a partir del §7.
- El `.gitignore` de este repo excluye `.claude/`: si se quiere versionar una skill, hay que excluirla de esa regla.
- Mientras tanto, este plan ya aplica su método y se puede seguir a mano.
