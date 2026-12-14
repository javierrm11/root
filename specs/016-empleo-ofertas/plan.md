# Plan 016 — Empleo: radar de ofertas, encaje y CV adaptado

> Estado: aprobado (2026-12-13) · Spec: `spec.md` (aprobada) · Rama: `feat/016-empleo-ofertas`

Decisiones que respeta:
- **DP-1 a DP-10 de la spec**, todas decididas. Este plan no las reabre. T7 las registra como **D-041** en `docs/decisiones.md` (Currículum pasa a Empleo; tabla `job_offers`; búsqueda por «Pedir a Claude» y MCP, sin rastrear portales ni leer el correo; «Teléfono» es un guion; CV adaptado en PDF con plantilla propia; el % se llama «Encaje»).
- D-020 (CI: lint, tipos y unit), D-022 (solo Claude, sin IA propia), D-038 (spec 013: un CV por usuario y recomendaciones).
- Multiusuario: RLS por `user_id` y carpeta `{user_id}/ofertas/` en el bucket `files`.

**Un ajuste menor a la spec, ya aplicado en ella:** los formularios de «Pedir a Claude» solo tienen selectores, texto y fecha (`AskField`). Los «portales» y la «carta» pasan de casillas a un **selector**, para no inventar un tipo de campo nuevo. No cambia ningún criterio de aceptación.

Ninguna tarea contradice una decisión registrada, salvo la frase de CLAUDE.md sobre la pantalla Currículum (`/curriculum`), que T7 actualiza.

**Requiere diseño: no** (§9 de la spec).

**Verificación ligera** (memoria del proyecto): cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`; al final, `npm run build` (rutas nuevas y movidas). La integración y los e2e se escriben pero no se ejecutan sin Docker (*(Docker)*). Las pantallas se miran una vez a mano.

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Base: migración, tipo, catálogos, esquemas y lógica pura, fila mínima | `supabase/migrations/20261214000000_ofertas_empleo.sql` (nuevo), `src/lib/types.ts`, `src/lib/constants.ts` (**solo** los catálogos nuevos), `src/features/empleo/input.ts` y `logic.ts` (nuevos), `tests/support/tables.ts` | CA-1 a CA-5 | — | no | tsc, lint, `npm run test:unit -- src/features/empleo`; *(Docker)* `db:reset` + `test:integ -- tests/integ/rls.test.ts tests/integ/catalogos.test.ts` |
| T2 | El PDF del CV adaptado | `package.json` y `package-lock.json` (la librería), `src/features/empleo/cv-pdf.ts` (nuevo, `server-only`) | CA-6 | T1 (`CvInput`) | no | unit con `unpdf` leyendo el PDF; tsc, lint |
| T3 | Servidor y MCP: guardado, lectura, acciones y las cinco herramientas | `src/features/empleo/offers.ts` (nuevo, `server-only`), `src/features/empleo/actions.ts` (nuevo, `"use server"`), `src/features/mcp/tools.ts` (**solo** 5 herramientas nuevas y la URL del aviso de `guardar_consejo_curriculum`), `src/features/common/actions.ts` (**solo** si hace falta registrar `job_offers` en `DELETABLE`) | CA-8, CA-10 a CA-22 | T1, T2 | no | todo el unit en verde; *(Docker)* `test:integ -- tests/integ/empleo.test.ts tests/integ/curriculum.test.ts tests/integ/mcp.test.ts` |
| T4 | «Pedir a Claude»: cinco formularios y mensajes | `src/features/estudios/ask.ts` (**solo** los kinds `job_*`), `src/features/estudios/components/ask-claude.tsx` (**solo** si hace falta para el contexto de la oferta) | CA-7 | T3 (citan sus herramientas) | no | unit de `ask`; tsc (los `Record<AskKind, …>` obligan a completarlo todo) |
| T5 | Mover Currículum a `/empleo`: pestañas, redirecciones y menú | `src/app/(app)/empleo/` (`page.tsx`, `(tabs)/layout.tsx`, `(tabs)/curriculum/page.tsx`), `src/app/(app)/curriculum/page.tsx` (pasa a redirigir), `src/components/layout/nav-config.ts` | CA-9, CA-22, CA-23 | — | sí (con T1 a T4) | tsc, lint, unit, `npm run build`; a mano: el CV de siempre en `/empleo/curriculum` |
| T6 | Pantallas: lista de ofertas y ficha | `src/app/(app)/empleo/(tabs)/ofertas/page.tsx` (nuevo), `src/app/(app)/empleo/oferta/[id]/page.tsx` (nuevo), `src/features/empleo/components/` (nuevo) | CA-24 a CA-27 | T3, T4, T5 | no | tsc, lint, unit, **`npm run build`**, y a mano en el navegador |
| T7 | Docs: `CLAUDE.md`, `docs/decisiones.md` (D-041), `docs/backlog.md` (#19), `ESTADO.md` (con el orden de despliegue) | esos cuatro | — | T6 | no | leerlo; lint |

### Detalle de cada tarea
**T1.**
- Migración con el boceto de §6 de la spec (tres enums, `job_offers`, índice y `setup_owned_table`). Los nombres de columna son los del boceto.
- `lib/constants.ts`: `JOB_SOURCES` (linkedin, infojobs, indeed, otro, correo, telefono, con etiqueta y tono), `JOB_STATUS`, `JOB_VERDICTS` y `GAP_SEVERITY` (bloquea, pesa, menor), con las claves **idénticas** a los enums de Postgres, más sus tipos. `JobOffer` en `types.ts`.
- `input.ts` (puro, sin `server-only`): `JobOfferInput`, `JobOffersInput`, `MatchInput`, `CvInput`, `normalizeUrl` y `offerKey`. La URL solo admite `http(s)` (se rechaza `javascript:`). Los mensajes de error van en español. `CvInput` limita el total a 30 000 letras.
- `logic.ts` (puro): `matchBand`, `isMatchStale`, `sortOffers` (encaje descendente, sin valorar al final, luego `created_at` descendente) y `blockerCount`.
- La fila mínima y los enums nuevos de `PAIRS` los escribe el tester.

**T2.**
- Librería de PDF de JS puro (DP-3: `pdf-lib` + `@pdf-lib/fontkit`), instalada con `npm install`. Si el unit o el build demuestran que no funciona (fuentes, empaquetado), el implementador **para y lo cuenta**: no cambia de librería por su cuenta.
- `renderCvPdf(cv: CvInput): Promise<Uint8Array>`: A4, una columna, DejaVu Sans y DejaVu Sans Bold de `assets/fonts` (se leen como las figuras), texto real, saltos de línea por ancho y saltos de página limpios (nunca una línea cortada ni un título solo al final). Secciones en este orden y solo las que tengan contenido: nombre y titular, contacto, resumen, experiencia, proyectos, formación, habilidades e idiomas.

**T3.**
- `offers.ts`:
  - `saveOffers(input)`: valida con `JobOffersInput` (primer mensaje de zod con la posición → `{ error }`), calcula `offerKey`, cuenta las ofertas del usuario (tope 500; con 499 caben una), inserta las nuevas en un solo `insert` y devuelve `{ guardadas, omitidas }`. Las repetidas se detectan por `dedupe_key` (y también dentro del mismo lote).
  - `saveMatch(input)`: lee la oferta (RLS; si no existe, «Oferta no encontrada»), lee `resumes.uploaded_at` (si no hay CV, `NO_RESUME` de `features/curriculum/input`) y guarda toda la valoración con `rated_at = now()` y `rated_resume_at` = esa fecha.
  - `saveAdaptedCv(id, cv, carta?)`: lee la oferta; **orden para no dejar archivos sueltos:** validar → `renderCvPdf` (si falla, error y nada guardado) → subir a `{user_id}/ofertas/<uuid>.pdf` → actualizar la fila (si falla, borrar el PDF nuevo) → solo entonces borrar el PDF anterior (`removePaths`). Sin `carta`, conserva la que hay.
  - `saveCallScript(id, guion)`, `listOffersForClaude(id?)` (lista de 200 sin `id`; detalle con `id`), `getOffersScreen(estado?, fuente?)` y `getOffer(id)` (con `signPaths` para el PDF y `resumes.uploaded_at` para `isMatchStale`). **Ninguna lectura de la pantalla trae `description` ni `call_script` en la lista.**
- `actions.ts`: `addOffer` (FormData con `text`/`oneOf` de `lib/form.ts`; «Ya tienes esta oferta» si la clave existe), `setOfferStatus(id, status)` y `deleteOffer(id)` (con `removeRowFile(supabase, "job_offers", id, "cv_path")` y luego `delete`), todas por `mutate()`.
- `tools.ts`: `ver_ofertas`, `guardar_ofertas`, `guardar_valoracion_oferta`, `guardar_cv_adaptado` y `guardar_guion_llamada`, con las descripciones que exige §2.5 (incluida `NO_INVENT` de `ask.ts` donde toque). Avisos con `notify` (`kind: "claude"`): uno por llamada a `guardar_ofertas` con al menos una guardada, uno al guardar el CV y otro al guardar el guion; **ninguno al valorar**. La URL del aviso de `guardar_consejo_curriculum` pasa a `/empleo/curriculum`.

**T4.**
- `AskKind` gana `job_search`, `job_mail`, `job_call`, `job_rate` y `job_adapt`. `AskContext` gana `offerId`, `offerTitle` y `offerCompany`.
- `ASK_FIELDS`: `job_search` (puesto: texto; ubicación: texto; portales: selector; cuántas: 3, 5 o 10), `job_mail` (desde cuándo: 7, 30 o 90 días), `job_call` (empresa y puesto: textos; a quién llamas: selector), `job_rate` (sin campos) y `job_adapt` (carta: selector).
- `buildPrompt` monta los mensajes con lo que fija CA-7 (herramientas citadas, `NO_INVENT`, solo los datos de la oferta en el correo, creación de la oferta `telefono` sin oferta previa). Ninguno entra en `SAVED_KINDS`. Hay que cuidar el tope de 14 000 letras del enlace (`MAX_MESSAGE`).

**T5.**
- Mover `app/(app)/curriculum/page.tsx` a `app/(app)/empleo/(tabs)/curriculum/page.tsx` **sin cambiar su contenido** (solo la cabecera: título «Empleo» y la barra de pestañas Currículum · Ofertas en `(tabs)/layout.tsx`, como `contenido/(tabs)/layout.tsx`).
- `empleo/page.tsx` redirige a `/empleo/curriculum`; `curriculum/page.tsx` redirige a `/empleo/curriculum`.
- `nav-config.ts`: la entrada pasa a `/empleo`, «Empleo», pista «Tu CV y las ofertas». `nav-config.test.ts` (spec 013) lo adapta el tester.

**T6.**
- `ofertas/page.tsx`: cabecera estática + `<Suspense>`; `searchParams` (`estado`, `fuente`) se leen fuera y se pasan como strings a una vista con `"use cache: private"` y `screenCache()`. Contiene la tarjeta «Buscar ofertas» (tres `AskClaude`), el botón «Añadir una oferta» (`FormSheet`), los filtros (`LinkPills`) y la lista (`Row` con `href` y `prefetch`).
- `oferta/[id]/page.tsx`: `params` fuera, vista cacheada con `Tabs` (Encaje · Mi CV · Llamada · Oferta), el estado con tres `ActionButton`, el enlace «Abrir oferta» (`target="_blank"`, `rel="noopener noreferrer"`) y «Borrar oferta» con confirmación. El texto de la oferta y el guion se pintan con `Markdown`, que ya es servidor; **solo `http(s)`** para el enlace.
- Todo con tokens y primitivas, sin hex; tonos de encaje con `tone-*`. El PDF se abre con la URL firmada.

**T7.** `CLAUDE.md`: la sección «Currículum» pasa a «Empleo» (ofertas, MCP, PDF, migración, ruta nueva), la estructura de `src/app` y la tabla de fases si procede. D-041, backlog #19 (a «hecha») y `ESTADO.md` con el orden de despliegue (migración → subir → reconectar el conector).

## Orden y reparto
T1 → T2 → T3 → T4 en secuencia (cada una usa lo anterior); T5 es independiente y puede ir antes o en paralelo; T6 las usa todas. **Propuesta: 3 implementadores en total**: (A) T1 + T2, (B) T3 + T4, (C) T5 + T6 + T7, sin worktrees (las zonas de T5 y T6 son pequeñas y el mismo implementador las encadena). Un commit por tarea.

## Riesgos del plan
- **La librería de PDF no se empaqueta en Vercel o la fuente no se lee:** se detecta en T2 con el unit, y en T6 con `npm run build`. Si falla, se para y se decide con el usuario (DP-3).
- **`tools.ts` es un archivo grande y lo tocan T3 y la 015:** T3 solo añade al final de `MCP_TOOLS` y cambia una URL.
- **Mover la pantalla de Currículum** puede romper sus pruebas: las adapta el tester antes del bloqueo (CA-22, CA-23).
- **Enlace de «Pedir a Claude» con texto largo:** el mensaje de `job_search` puede crecer con valores largos; T4 comprueba el tope (`MAX_MESSAGE`) igual que los kinds de la 013.
