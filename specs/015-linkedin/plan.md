# Plan 015 — Publicaciones de LinkedIn escritas por Claude

> Estado: aprobado (2026-12-13) · Spec: `spec.md` (aprobada) · Rama: `feat/015-linkedin`

Decisiones que respeta:
- **DP-1 a DP-7 de la spec**, todas decididas. Este plan no las reabre. T4 las registra como **D-040** en `docs/decisiones.md` (Contenido pasa de «solo TikTok» a TikTok y LinkedIn; tabla `linkedin_posts`; Claude guarda en silencio y por iniciativa propia; la imagen es siempre un dibujo de Claude; el recordatorio va en el resumen de la mañana).
- D-020 (CI: lint, tipos y unit), D-022 (solo Claude), D-018/spec 004 (el dibujo de SVG a PNG se reutiliza, no se cambia).
- Multiusuario: RLS por `user_id` y carpeta `{user_id}/linkedin/` en el bucket `files`.

Ninguna tarea contradice una decisión registrada, salvo la frase «solo TikTok» de la fase 3, que T4 actualiza.

**Requiere diseño: no** (§9 de la spec): una tarjeta con `Chip`, `ActionButton`, `CopyButton` y `EmptyState`.

**Verificación ligera** (memoria del proyecto): cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`; al final, `npm run build` (ruta nueva). La integración y los e2e se escriben pero no se ejecutan sin Docker (*(Docker)*). La pantalla se mira una vez a mano.

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Base: migración, tipo, esquema y lógica pura, fila mínima | `supabase/migrations/20261213000000_linkedin_posts.sql` (nuevo), `src/lib/types.ts`, `src/features/contenido/linkedin-input.ts` (nuevo), `tests/support/tables.ts` | CA-1 a CA-3 | — | no | tsc, lint, `npm run test:unit -- src/features/contenido/linkedin-input`; *(Docker)* `db:reset` + `test:integ -- tests/integ/rls.test.ts` |
| T2 | Servidor y MCP: extraer `drawSvgToPng`; guardado, lectura, acciones y las dos herramientas | `src/features/estudios/figures.ts` (**solo** extraer `drawSvgToPng`), `src/features/contenido/linkedin.ts` (nuevo, `server-only`), `src/features/contenido/linkedin-actions.ts` (nuevo, `"use server"`), `src/features/mcp/tools.ts` (**solo** 2 herramientas nuevas) | CA-4 a CA-11 | T1 | no | todo el unit en verde; *(Docker)* `test:integ -- tests/integ/linkedin.test.ts tests/integ/figures.test.ts tests/integ/mcp.test.ts` |
| T3 | Calendario, cron y pantalla | `src/features/calendario/queries.ts` (**solo** los posts), `src/app/api/cron/notificaciones/route.ts` (**solo** la línea de contenido), `src/app/(app)/contenido/(tabs)/layout.tsx` (**solo** la pestaña), `src/app/(app)/contenido/(tabs)/linkedin/page.tsx` (nuevo), `src/features/contenido/components/linkedin-post.tsx` (nuevo) | CA-12 a CA-16 | T2 | no | tsc, lint, unit, **`npm run build`**, y a mano en el navegador |
| T4 | Docs: `CLAUDE.md`, `docs/decisiones.md` (D-040), `docs/backlog.md` (#18), `ESTADO.md` (con el orden de despliegue) | esos cuatro | — | T3 | no | leerlo; lint |

### Detalle de cada tarea
**T1.** Migración con el SQL de §6 de la spec. `LinkedinPost` en `types.ts`. `linkedin-input.ts` es puro (sin `server-only`) y exporta `LinkedinPostInput`, `normalizePostText`, `postDayError` y `postWhenLabel`. `tests/support/tables.ts` ya llevará la fila mínima (la escribe el tester).

**T2.**
- `figures.ts`: `export async function drawSvgToPng(svg: string): Promise<Buffer>` (registrar fuentes, `loadImage` de `prepareSvg(svg)` con el mismo mensaje de error «No se pudo dibujar el SVG: revisa que esté bien formado» y `toPng(image)`); `saveDrawing` pasa a usarla y no cambia nada más.
- `linkedin.ts`:
  - `savePost(input)`: valida con `LinkedinPostInput` (primer mensaje de zod → `{ error }`), `postDayError(dia, todayISO())`, normaliza el texto. Con `id`, lee la fila (RLS) y si no existe devuelve «Post no encontrado». **Orden para no dejar archivos sueltos:** dibujar el PNG (si hay SVG; si falla, error y nada guardado) → subir a `{user_id}/linkedin/<uuid>.png` → insertar o actualizar la fila (si falla, borrar el PNG nuevo) → solo entonces borrar el PNG anterior si se sustituyó. Con `id` y sin SVG, `image_path` e `image_alt` no cambian. Devuelve `{ id, aviso? }`, donde `aviso` sale si otro post **pendiente** (sin `published_at`, distinto id) tiene la misma fecha.
  - `listPostsForClaude()`: todos los pendientes (por día y hora) y los 10 publicados más recientes (por `published_at`), con el texto completo.
  - `getLinkedinPosts()`: lo que pinta la pantalla (pendientes por `publish_date, publish_time` ascendente; luego publicados por `published_at` descendente), con la URL firmada de la imagen (`signPaths`) y `state`: `pendiente`, `paso` (pendiente con `publish_date < hoy`) o `publicado`.
  - `postsOn(supabase, day)`: pendientes de ese día (para el cron).
- `linkedin-actions.ts`: `setPostPublished(id, done)` (`published_at` = ahora o `null`) y `deleteLinkedinPost(id)` (`removeRowFile(supabase, "linkedin_posts", id, "image_path")` y luego delete), ambas por `mutate()`.
- `tools.ts`: `guardar_post_linkedin` (entrada de `LinkedinPostInput`, sin avisar; devuelve `{ id, mensaje: "Post guardado en root (pestaña LinkedIn de Contenido).", aviso? }`) y `ver_posts_linkedin` (`{ hoy, posts }` con las claves del contrato). Las descripciones llevan lo que pide §2.2 de la spec.

**T3.**
- `calendario/queries.ts`: `linkedin_posts` entre `from` y `to` (`range`), con `type: "post"`, `area: "contenido"`, `done: Boolean(published_at)`, título «Publicar en LinkedIn «T»», subtítulo «A las <hora>», `href: "/contenido/linkedin"`.
- Cron (mañana): en el bloque `if (on.contenido)`, tras las tareas de vídeo, `postsOn(supabase, today)` y la parte «LinkedIn: «T» a las 8:30 · …» dentro de la **misma** línea «Contenido: …» (o una línea «Contenido: LinkedIn …» si no hay tareas de vídeo). Solo pendientes de hoy.
- `layout.tsx`: `{ href: "/contenido/linkedin", label: "LinkedIn" }` al final de `TABS`; comentario «Contenido (TikTok y LinkedIn)».
- `page.tsx`: patrón de la casa (cabecera estática + `<Suspense fallback={<Skeleton/>}>` + componente con `"use cache: private"` + `screenCache()`); estado vacío con el texto de la spec.
- `linkedin-post.tsx`: tarjeta (servidor): título, chip de estado (`tone-*`: pendiente `content`, «Pasó el día» `mut`, publicado `gym`), `postWhenLabel` y motivo, `<img>` con `alt` (sin `next/image` si da problemas con URLs firmadas; `loading="lazy"`), enlace «Abrir imagen», texto en un bloque `whitespace-pre-wrap`, y los botones: `CopyButton value={body} label="Copiar texto"`, `ActionButton` «Marcar como publicado»/«Marcar como pendiente» y «Borrar» con `confirm`. Zonas táctiles de 44 px.

## Contratos para los tests
Se escriben antes que el código; `tsc` y el unit pueden estar en rojo en la rama hasta T2.

```ts
// src/lib/types.ts
export type LinkedinPost = Owned & {
  title: string; body: string; image_path: string | null; image_alt: string | null;
  publish_date: string; publish_time: string; reason: string | null; published_at: string | null;
};

// src/features/contenido/linkedin-input.ts (puro)
export const LinkedinPostInput = z.object({
  id: z.string().uuid().optional(),
  titulo: z.string().trim().min(1, "Ponle un título al post").max(120, "El título es demasiado largo (máx. 120 letras)"),
  texto: z.string().min(1).max(3000, "El post es demasiado largo (máx. 3 000 letras)"), // se normaliza antes de contar: ver abajo
  dia: z.string() /* YYYY-MM-DD, fecha real */, hora: z.string() /* HH:MM, 00:00–23:59 */,
  motivo: z.string().trim().max(300, "El motivo es demasiado largo (máx. 300 letras)").optional(),
  imagen_svg: SvgInput.optional(), // de figure-input.ts
  imagen_descripcion: z.string().trim().max(300, "La descripción de la imagen es demasiado larga (máx. 300 letras)").optional(),
}).refine(/* imagen_svg sin imagen_descripcion → error con el path imagen_descripcion */, "Describe la imagen (imagen_descripcion)");
/** \r\n → \n, sin espacios al final de línea, 3+ saltos → 2, extremos recortados. */
export function normalizePostText(text: string): string;
/** null si el día vale (hoy o posterior); si no, «El día ya pasó: elige hoy o uno posterior». */
export function postDayError(day: string, today: string): string | null;
/** «Mar 15 dic · 8:30» */
export function postWhenLabel(day: string, time: string): string;

// src/features/contenido/linkedin.ts (server-only)
export function savePost(input: z.infer<typeof LinkedinPostInput>): Promise<{ error: string } | { id: string; aviso?: string }>;
export function listPostsForClaude(): Promise<Array<{ id: string; titulo: string; texto: string; dia: string; hora: string; motivo: string | null; tiene_imagen: boolean; publicado: boolean; publicado_el: string | null }>>;
export function getLinkedinPosts(): Promise<Array<LinkedinPost & { imageUrl: string | null; state: "pendiente" | "paso" | "publicado" }>>;

// src/features/contenido/linkedin-actions.ts ("use server")
export function setPostPublished(id: string, done: boolean): Promise<ActionResult>;
export function deleteLinkedinPost(id: string): Promise<ActionResult>;
```

**MCP.**
- `guardar_post_linkedin` · entrada `LinkedinPostInput` · salida `{ id, mensaje, aviso? }` o `{ error }`. Sin aviso en `notifications`.
- `ver_posts_linkedin` · entrada `z.object({})` · salida `{ hoy, posts: [{ id, titulo, texto, dia, hora, motivo, tiene_imagen, publicado, publicado_el }] }`.
- Errores: «Post no encontrado», «El día ya pasó: elige hoy o uno posterior», y los de zod.

## Orden de ejecución
```
Paso de tests → T1 → T2 → T3 → T4
```
T2 necesita el esquema y el tipo de T1; T3 usa `getLinkedinPosts`, `postsOn` y las acciones de T2. `tools.ts` y `figures.ts` solo los toca T2; el cron y el calendario, solo T3.

## Plan de tests
Archivos nuevos: `src/features/contenido/linkedin-input.test.ts` (unit), `tests/integ/linkedin.test.ts` (integración, como `resumen-tema.test.ts`: usuarios A y B con `createTestUser()`, `runAsUser`, `tool.run(tool.input.parse(args))`, `quietOff`; un SVG pequeño válido de 1200×627 como constante) y `tests/e2e/flujos/linkedin.spec.ts` (e2e de flujo, solo `movil`, con `sembrar()`, y la imagen sembrada subida a Storage desde el test como hace `figuras.spec.ts`). Crecen: `tests/unit/schemas.test.ts`, `tests/integ/cron.test.ts` (CA-13, o un `describe` nuevo en `linkedin.test.ts` si cron.test.ts no encaja) y `tests/support/tables.ts`.

| CA | Test | Nivel | Archivo |
|----|------|-------|---------|
| CA-1 | `LinkedinPostInput`: límites 120/121, 3 000/3 001, 300/301, fechas y horas inválidas, `id` no uuid, SVG sin descripción | unit | `linkedin-input.test.ts` |
| CA-2 | `normalizePostText` con los ejemplos de la spec | unit | `linkedin-input.test.ts` |
| CA-3 | `postDayError` ayer/hoy/mañana, y `postWhenLabel` | unit | `linkedin-input.test.ts` |
| CA-4 | Las dos herramientas existen, `ver_posts_linkedin` sin entrada, descripciones con las frases clave, la lista de herramientas citadas por los mensajes no cambia | unit | `schemas.test.ts` |
| CA-5 | Crear con imagen: fila, texto normalizado, PNG en `<userId>/linkedin/`, sin aviso | integ | `linkedin.test.ts` |
| CA-6 | Día pasado, SVG con `<script>`, sin `viewBox`, sin descripción: error y nada guardado | integ | `linkedin.test.ts` |
| CA-7 | Editar por `id` conservando y sustituyendo la imagen; `published_at` intacto | integ | `linkedin.test.ts` |
| CA-8 | `aviso` si hay otro pendiente el mismo día | integ | `linkedin.test.ts` |
| CA-9 | B contra el post de A (guardar con su id, ver, publicar, borrar) | integ | `linkedin.test.ts` («cuentas separadas») |
| CA-10 | `ver_posts_linkedin`: pendientes y 10 publicados, texto completo | integ | `linkedin.test.ts` |
| CA-11 | `setPostPublished` y `deleteLinkedinPost` (fila y PNG) | integ | `linkedin.test.ts` |
| CA-12 | `getCalendarItems` con el post pendiente y el publicado | integ | `linkedin.test.ts` |
| CA-13 | Cron de la mañana con y sin el interruptor | integ | `cron.test.ts` o `linkedin.test.ts` |
| CA-14 | Pestaña «LinkedIn» y estado vacío | e2e | `linkedin.spec.ts` |
| CA-15 | Orden, chips, día y hora, motivo, imagen y texto con líneas en blanco | e2e | `linkedin.spec.ts` |
| CA-16 | Copiar, marcar como publicado y pendiente, y borrar | e2e | `linkedin.spec.ts` |

Tests que ya existen y cambian: `schemas.test.ts` solo se amplía (la lista de herramientas citadas por los mensajes no cambia). `figures.test.ts` y `figuras-tema.test.ts` deben seguir en verde tras extraer `drawSvgToPng` (*Docker*).

## Migraciones de BD
`supabase/migrations/20261213000000_linkedin_posts.sql` (T1), posterior a `…_formulas_tema.sql`: el SQL de §6 de la spec. Producción: aplicar en el SQL editor **antes** de subir a `main` y después reconectar el conector.

## Decisiones pendientes
No reabre ninguna DP de la spec.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión |
|---|----------|----------|---------------------------|----------|
| DP-P1 | ¿Dónde vive el código? | (a) en `features/contenido/` junto a lo de TikTok; (b) un módulo `features/linkedin/` | (a): es una pestaña de Contenido y reutiliza `queries`/`components` de ahí (media) | (a), aprobada con el plan (2026-12-13) |
| DP-P2 | ¿Cómo se cuenta el límite de 3 000 letras? | (a) tras normalizar el texto; (b) sobre el texto tal cual llega | (a): lo que se guarda es lo normalizado y lo que cuenta LinkedIn (media) | (a), aprobada con el plan (2026-12-13) |
| DP-P3 | `<img>` o `next/image` para la imagen firmada | (a) `<img>` con `loading="lazy"` y `alt`; (b) `next/image` | (a): las URLs firmadas cambian cada hora y ya se usa `<img>` para figuras y portadas (media) | (a), aprobada con el plan (2026-12-13) |

## Riesgos de implementación
- **Choque: extraer `drawSvgToPng` de `saveDrawing`.** Tocar `figures.ts` puede romper las figuras de guías y resúmenes. → Cambio mínimo (mover el cuerpo, mismos mensajes) y `figures.test.ts` y `figuras-tema.test.ts` lo cubren (*Docker*).
- **Choque: `SvgInput` dice «usa trazos oscuros: el fondo es blanco».** Para LinkedIn, Claude puede pintar un fondo. → La descripción de `guardar_post_linkedin` lo aclara; el esquema no cambia (`toPng` pinta blanco debajo, no encima).
- **Choque: el cron arma la línea «Contenido:» solo con vídeos.** → T3 la amplía sin cambiar su forma cuando no hay posts.
- **Choque: `CalendarItem.type` gana `"post"`.** `tsc` detecta cualquier `switch` o mapa exhaustivo que lo use; `mover` y `marcar_hecho` no lo aceptan y no cambian.
- **Archivos sueltos si falla algo a mitad.** → Orden de `savePost` en T2 (PNG nuevo borrado si falla la fila; el viejo, solo después de guardar).
- **Integración y e2e sin ejecutar.** → Lo puro (esquemas, normalización, día) va en unit, que corre en CI.
