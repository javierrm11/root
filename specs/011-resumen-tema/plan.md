# Plan 011 — Resumen del tema, escrito por Claude

> Estado: aprobado · Spec: `spec.md` · Rama: `feat/011-resumen-tema`

Decisiones que respeta:
- **D-031 y D-032** (registradas tras aprobar la spec).
- **DP-1 a DP-17 de la spec.** En especial:
  - `topics.summary` sin tabla nueva;
  - `study_figures.topic_id` con `check` de «uno de los dos»;
  - `kind = 'summary'` en `claude_requests`, sin guardar `modo`;
  - «Tipos» en vez de «Tipos de ejercicio»;
  - `?tema=&apartado=resumen`;
  - se aceptan los paneles montados (DP-16) y no se bloquean las imágenes externas (DP-17).
- **Las anteriores:**
  - D-018: se amplía, no se rompe; `figureUrls` de guías y tandas no cambia.
  - D-021: se amplía con `summary`.
  - D-022: los resúmenes viejos se quedan.
  - D-023: misma ficha con pestañas.
  - D-029: el resumen no cuenta para el dominio.

Ninguna tarea contradice una decisión registrada.

**Requiere diseño: no.** Lo confirma la §9 de la spec: no hay pantallas nuevas, solo una pestaña dentro de la tarjeta del tema con primitivas que ya existen. El ajuste de las pestañas está decidido (DP-14) y lo comprueba CA-17.

**Verificación ligera** (memoria del proyecto):
- Cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`.
- La integración y los e2e se escriben (paso de tests) pero no se ejecutan, porque no hay Docker. Las órdenes de la columna «Cómo se verifica» marcadas con *(Docker)* son las que hay que pasar cuando lo haya.
- En CI solo corren lint, tipos y unit (D-020).

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Migración y tipos: `study_figures.topic_id` con su `check` e índice, `claude_requests.kind` con `'summary'`, comentario de `topics.summary`; `ClaudeRequest.kind` y el tipo `StudyFigure` | `supabase/migrations/20261207000000_resumen_tema.sql` (nuevo), `src/lib/types.ts` | CA-10, CA-13 (parte de BD) | — | no (va la primera) | `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run db:reset` + `npm run test:env` + `npm run test:integ -- tests/integ/figuras-tema.test.ts -t "CA-10"` y `tests/integ/rls.test.ts` |
| T2 | Figuras del tema: `figureIds`; dueño `{ exerciseTypeId?, topicId? }` comprobado antes de `loadPage`; `figurePaths` con las figuras de tema; `figureUrlsById` y `topicFigures`; `guardar_figura_recorte` y `guardar_figura_dibujo` con `topic_id` | `src/features/estudios/figure-input.ts`, `src/features/estudios/figures.ts`, `src/features/mcp/tools.ts` (**solo** las dos herramientas de figuras) | CA-4 (`figureIds`), CA-9, CA-11 | T1 | sí, con T5 | `npm run test:unit -- src/features/estudios/figure-input.test.ts`; `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run test:integ -- tests/integ/figuras-tema.test.ts tests/integ/figures.test.ts` |
| T3 | Guardar y leer el resumen en el servidor: `SummaryInput`, `saveTopicSummary`, `loadTopicSummary`; `FILE_COLUMNS` exportado; `loadStudyBase` sin `summary` (`TopicBase`); `getSubjectDetail` con `summaryFigures` | `src/features/estudios/summary-input.ts` (nuevo), `src/features/estudios/summary.ts` (nuevo), `src/features/estudios/actions.ts`, `src/features/estudios/queries.ts` | CA-14 (parte de `getSubjectDetail`); prepara CA-5 a CA-8 y CA-12 | T2 | no (después de T2; usa `figureIds` y `figureUrlsById`) | `npx tsc --noEmit`; `npm run lint`; `npm run test:unit`; *(Docker)* `npm run test:integ -- tests/integ/resumen-tema.test.ts -t "CA-14"` |
| T4 | MCP del resumen: `ver_resumen_tema`, `guardar_resumen_tema` (aviso y `aviso` de figuras) y `asignatura` con `tiene_resumen` y `resumen_actualizado` | `src/features/mcp/tools.ts` | CA-4 (esquema), CA-5, CA-6, CA-7, CA-8, CA-12, CA-14 (parte del `aviso`) | T2, T3 | sí, con T6 | `npm run test:unit -- tests/unit/schemas.test.ts` (verde con T5); `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run test:integ -- tests/integ/resumen-tema.test.ts tests/integ/mcp.test.ts` |
| T5 | «Pedir a Claude» del resumen: `AskKind` y `SAVED_KINDS` con `"summary"`, `ASK_FIELDS.summary`, frases, `buildPrompt`, `visibleFields`, `savedValues`, `describeRequest`; `saveRequest` con `savedValues`; `AskClaude` pinta `visibleFields` y mezcla los «Usados antes» | `src/features/estudios/ask.ts`, `src/features/estudios/ask-actions.ts`, `src/features/estudios/components/ask-claude.tsx` | CA-1, CA-2, CA-3, CA-13 | T1 | sí, con T2 y T3 | `npm run test:unit -- src/features/estudios/ask.test.ts`; `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run test:integ -- tests/integ/ask.test.ts` |
| T6 | Pestaña «Resumen»: `TopicSummary` (vacío, fecha, botón y `<Markdown figures>`), pestañas «Archivos · Tipos · Contenidos · Resumen», hueco `gap-4 md:gap-5`, y la ficha pasa `summaryFigures` | `src/features/estudios/components/topic-item.tsx`, `src/components/ui/tabs.tsx`, `src/app/(app)/estudios/asignatura/[id]/page.tsx` | CA-15, CA-16, CA-17 | T3, T5 | sí, con T4 | `npx tsc --noEmit`; `npm run lint`; `npm run build` (Cache Components); *(Docker)* `npm run test:e2e -- tests/e2e/flujos/resumen-tema.spec.ts tests/e2e/flujos/estudios.spec.ts tests/e2e/flujos/dominio.spec.ts tests/e2e/flujos/pedir-claude.spec.ts` |
| T7 | Enlace al resumen: `Subject` lee `searchParams` (`tema`, `apartado`) y los pasa como strings a `SubjectView`; `defaultId` del tema y `defaultTab` de `TopicPanel` | `src/app/(app)/estudios/asignatura/[id]/page.tsx`, `src/features/estudios/components/topic-item.tsx` | CA-18 | T6 | no (mismos archivos que T6) | `npx tsc --noEmit`; `npm run lint`; `npm run build`; *(Docker)* `npm run test:e2e -- tests/e2e/flujos/resumen-tema.spec.ts` |
| T8 | Docs: `CLAUDE.md` (resumen del tema, figuras del tema, `ver_resumen_tema` y `guardar_resumen_tema`, migración `…_resumen_tema.sql`, `topics.summary` ya no es de Gemini, «Usados antes» con resúmenes) y la fila #14 de `docs/backlog.md` si falta | `CLAUDE.md`, `docs/backlog.md` | — | T4, T7 | sí, con T7 (no comparten archivos) | Lectura; `npm run lint` |

Al final, con todo integrado: `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`. Con Docker, además `npm test` y `npm run test:e2e`. Es verificación ligera: solo lint y tests, sin capturas.

### Detalle de cada tarea

**T1 — Migración y tipos**
- La migración `20261207000000_resumen_tema.sql` lleva exactamente el SQL de la §6 de la spec:
  - `study_figures`: `exercise_type_id` sin `not null`, `topic_id uuid references public.topics (id) on delete cascade`, la `constraint study_figures_one_owner check (num_nonnulls(exercise_type_id, topic_id) = 1)` y un índice en `topic_id`.
  - `claude_requests`: `drop`/`add constraint claude_requests_kind_check` con `'summary'`.
  - El `comment on column public.topics.summary`.
- No edita ninguna migración aplicada.
- No hay tabla nueva: `tests/support/tables.ts` y `rls.test.ts` no cambian (la fila mínima de `study_figures` sigue siendo válida). No hay enum nuevo: `catalogos.test.ts` no cambia.
- `src/lib/types.ts`:
  - `ClaudeRequest.kind: "types" | "guide" | "practice" | "summary"`;
  - tipo nuevo `StudyFigure = Owned & { exercise_type_id: string | null; topic_id: string | null; storage_path: string; description: string; source: "recorte" | "dibujo" }`.

**T2 — Figuras del tema** (contratos abajo)
- `figure-input.ts`: `figureIds(markdown)` con la regex de la spec. Respeta las mayúsculas tal como vienen, quita repetidos sin distinguir mayúsculas y conserva el orden de la primera aparición. `figureId` no cambia.
- `figures.ts`:
  - `figureOwner(supabase, owner)`, privada, resuelve en este orden:
    1. exactamente uno, o lanza `Error("Indica exercise_type_id o topic_id (uno de los dos)")`;
    2. que exista por RLS, o lanza `"Tipo de ejercicio no encontrado"` o `"Tema no encontrado"`.

    Devuelve las columnas para el `insert`: `{ exercise_type_id }` o `{ topic_id }`.
  - `saveCrop(owner, …)` y `saveDrawing(owner, …)` llaman a `figureOwner` **antes** de `loadPage` o de `prepareSvg`/`loadImage`. `saveFigure` recibe ya las columnas.
  - `figurePaths`: con `"topic"`, suma `study_figures.storage_path` con `topic_id = id`; con `"subject"`, suma las de `topics!inner(subject_id)` con `topics.subject_id = id`. Son dos consultas en paralelo y se unen las rutas. `"type"` no cambia.
  - `figureUrlsById(supabase, ids)`: si `ids` está vacío, no consulta. Si no, `select("id, storage_path").in("id", ids)` y `signPaths`. Devuelve un `Record` indexado por el id **tal como venía en `ids`** (se casa sin distinguir mayúsculas).
  - `topicFigures(supabase, topicId)`: `id, description` de `study_figures` con `topic_id = topicId`, por `created_at`.
  - `figureUrls(supabase, typeId)` no cambia.
- `tools.ts`, **solo** `guardar_figura_recorte` y `guardar_figura_dibujo`:
  - `exercise_type_id: id.optional()` y `topic_id: id.optional()`, sin `.refine`;
  - `run` pasa `{ exerciseTypeId, topicId }`;
  - las descripciones dicen que `topic_id` es para el resumen del tema.
- `deleteTopic` y `deleteSubject` (en `actions.ts`) no se tocan: ya llaman a `figurePaths`.

**T3 — Resumen en el servidor**
- `summary-input.ts` (nuevo, puro, sin `server-only`): `MAX_SUMMARY = 50_000` y `SummaryInput` con los mensajes de la spec.
- `actions.ts`: `saveTopicSummary` tal como el ejemplo de la §5 de la spec (lectura previa de `title, subject_id, summary`, `hadSummary` en una variable de fuera y `SummaryInput.safeParse`). Con un error de validación, devuelve el primer mensaje de zod.
- `summary.ts` (nuevo, `import "server-only"`): `loadTopicSummary(supabase, topicId)`.
  - Lee en paralelo:
    - el tema (`id, title, subject_id, summary, summary_at`) con `subjects(name)`;
    - `topicFigures`;
    - `study_files` con `FILE_COLUMNS` y `topic_id = topicId`, por `created_at`;
    - `topic_contents` (`title`), por `position`.
  - Devuelve `null` si el tema no existe o no es visible.
- `queries.ts`:
  - `export const FILE_COLUMNS` (sin cambiar su valor).
  - `TOPIC_BASE_COLUMNS = "id, user_id, created_at, subject_id, title, mastery, mastery_manual, position"` y `export type TopicBase = Omit<Topic, "summary" | "summary_at">`. `loadStudyBase` los usa (`must<TopicBase[]>`). Todos los usos de `loadStudyBase` están en `queries.ts` (comprobado), así que el cambio de tipo no sale del archivo.
  - `getSubjectDetail`: sigue leyendo `topics.*`. Tras leer los temas, calcula `figureIds` de todos los `summary` no vacíos (unidos y sin repetidos) y añade `summaryFigures: await figureUrlsById(supabase, ids)` al resultado.

**T4 — MCP del resumen**
- `ver_resumen_tema`:
  - `input: z.object({ topic_id: id })`;
  - `run`: `loadTopicSummary` y, si es `null`, `{ error: "Tema no encontrado" }`;
  - si no, la salida de la §2.3, con `en_el_resumen` = el id está en `figureIds(resumen ?? "")` (sin distinguir mayúsculas) y `leido = Boolean(content_source)`.
- `guardar_resumen_tema`:
  - `input: z.object({ topic_id: id, resumen: SummaryInput })`;
  - `run`:
    1. `saveTopicSummary`; si trae `error`, devuelve `{ error }`.
    2. `notify` con el título según `hadSummary`, el cuerpo y la url de la spec.
    3. El `aviso` de figuras: `figureIds(resumen)` menos las encontradas con `.in("id", ids)` (no consulta si está vacía).

    Devuelve `{ mensaje: "Resumen guardado y avisado al móvil.", aviso? }`.
- `asignatura`: cambia `resumen: t.summary` por `tiene_resumen: Boolean(t.summary?.trim())` y `resumen_actualizado: t.summary_at`, y su descripción dice «el resumen se lee con ver_resumen_tema».
- No toca las herramientas de figuras (son de T2).

**T5 — «Pedir a Claude» del resumen**
- `ask.ts`:
  - los tipos y funciones de los contratos;
  - los mapas de frases con el texto **literal** de la tabla de la §2.2 de la spec;
  - el orden de `buildPrompt("summary")` de la §2.2.

  En `describeRequest`, `"extension"` entra en la lista de campos que salen aunque estén por defecto (con `modalidad`, `cantidad` y `nivel`), y los campos con `onlyIf` se saltan. La rama de `ejemplos` (guía) no cambia.
- `ask-actions.ts` › `saveRequest`:
  - guarda `savedValues(kind, options)`;
  - compara con `savedValues(kind, r.options)` de las guardadas.
- `ask-claude.tsx`:
  - pinta `visibleFields(kind, context)`;
  - el clic en un «Usado antes» hace `setValues((v) => cleanValues(kind, { ...v, ...r.options }))`;
  - `cleanValues` y `buildPrompt` siguen recibiendo todos los valores.

**T6 — Pestaña «Resumen»**
- `topic-item.tsx`:
  - `TopicPanel` recibe `figures: Record<string, string>`.
  - Las pestañas son `archivos` («Archivos»), `tipos` («Tipos»), `contenidos` («Contenidos») y `resumen` («Resumen»), siempre, con `defaultId="tipos"`.
  - `TopicSummary` (Server Component, en el mismo archivo):
    - **Sin resumen:** el texto vacío y, si `topic.files.length === 0`, la línea de «Sube antes la teoría…». Luego `AskClaude kind="summary"` con la etiqueta «Pedir a Claude», `variant="action"`, `context = { subject, topic, topicId, hasSummary: false }` y `saved={requests}`.
    - **Con resumen:** una fila con «Actualizado el {formatShortDay(todayISO(new Date(summary_at)))}» (solo si `summary_at`) y `AskClaude` «Pedir cambios a Claude» (`hasSummary: true`). Debajo, `<Markdown className="text-sm" figures={figures}>`.
    - Sin botones de editar ni de borrar.
- `tabs.tsx`: la lista `underline` pasa de `gap-5` a `gap-4 md:gap-5`. Si CA-17 sigue fallando, el texto de las pestañas `underline` pasa a `text-[13px] md:text-sm` (DP-14). Afecta a todas las pestañas subrayadas, que es lo que se busca.
- `page.tsx`: `SubjectView` toma `summaryFigures` de `getSubjectDetail` y lo pasa a cada `TopicPanel` como `figures`.
- Cache Components: no hay lecturas nuevas fuera del `…View` cacheado. `todayISO(new Date(summary_at))` formatea una fecha guardada, no lee la hora actual, así que no necesita `io()`.

**T7 — Enlace al resumen**
- `page.tsx`:
  - `SubjectPage` recibe también `searchParams: Promise<{ tema?: string | string[]; apartado?: string | string[] }>`.
  - `Subject` los `await`a dentro del `<Suspense>` que ya existe y pasa `tema` y `apartado` como `string | undefined` (el primero si viene un array) a `SubjectView({ id, tema, apartado })`, como `CalendarView`.
  - En `SubjectView`, `defaultId` de los temas es `tema` si es el id de uno de sus temas y, si no, el de hoy (el primer tema con prioridad).
- `topic-item.tsx`: `TopicPanel` gana `defaultTab?: "resumen"`. `SubjectView` lo pasa solo al tema elegido por `tema` y solo si `apartado === "resumen"`. Con eso, `Tabs` usa `defaultId={defaultTab ?? "tipos"}`.
- Comprobar con `npm run build` que no hay errores de Cache Components.

**T8 — Docs**
- `CLAUDE.md`:
  - «Estudiar con Claude»: figuras colgadas de tipo o de tema; resumen del tema con `ver_resumen_tema` y `guardar_resumen_tema`; `kind 'summary'` en «Usados antes».
  - «Base de datos»: la migración `…_resumen_tema.sql`.
  - Fase 5 / `topics.summary`: ahora lo escribe Claude.
  - Pestañas del tema: «Archivos · Tipos · Contenidos · Resumen».
- `docs/backlog.md`: fila #14 si no está.
- No toca código.

### Contratos para los tests
Los tests se escriben antes que el código y quedan bloqueados, así que estos nombres y formas los fija el plan. Hasta que cada tarea termine, `tsc` y el unit pueden estar en rojo en la rama por los imports que aún no existen; es lo esperado.

```ts
// src/features/estudios/figure-input.ts (puro)
/** uuid citados como figura:<id>, sin repetidos (sin distinguir mayúsculas), en orden de aparición. */
export function figureIds(markdown: string): string[];

// src/features/estudios/summary-input.ts (nuevo, puro)
export const MAX_SUMMARY = 50_000;
export const SummaryInput: z.ZodString; // z.string().trim().min(1, "El resumen está vacío").max(MAX_SUMMARY, "El resumen es demasiado largo (máx. 50 000 caracteres)")

// src/features/estudios/figures.ts (server-only)
export type FigureOwner = { exerciseTypeId?: string | null; topicId?: string | null };
export type SavedFigure = { id: string; markdown: string; mensaje: string };
export function saveCrop(owner: FigureOwner, fileId: string, page: number, crop: CropInput, description: string): Promise<SavedFigure>;
export function saveDrawing(owner: FigureOwner, svg: string, description: string): Promise<SavedFigure>;
export function figureUrlsById(supabase: Db, ids: string[]): Promise<Record<string, string>>;
export function topicFigures(supabase: Db, topicId: string): Promise<Array<{ id: string; description: string }>>;
// figurePaths(supabase, "type" | "topic" | "subject", id) y figureUrls(supabase, typeId): misma firma que hoy.
// Errores (lanzados): "Indica exercise_type_id o topic_id (uno de los dos)", "Tipo de ejercicio no encontrado", "Tema no encontrado".

// src/features/estudios/actions.ts
export function saveTopicSummary(
  topicId: string,
  summary: string,
): Promise<{ error?: string } | { topic: { title: string; subject_id: string; hadSummary: boolean } }>;

// src/features/estudios/summary.ts (server-only)
export type TopicSummaryView = {
  topic: { id: string; title: string; subject_id: string; summary: string | null; summary_at: string | null };
  subjectName: string;
  figures: Array<{ id: string; description: string }>;
  files: StudyFileMeta[];
  contents: Array<{ title: string }>;
};
export function loadTopicSummary(supabase: Db, topicId: string): Promise<TopicSummaryView | null>;

// src/features/estudios/queries.ts
export const FILE_COLUMNS: string;
export type TopicBase = Omit<Topic, "summary" | "summary_at">;
// getSubjectDetail(id) devuelve además: summaryFigures: Record<string, string>

// src/features/estudios/ask.ts
export type AskKind = "types" | "guide" | "practice" | "plan" | "subject" | "summary";
export const SAVED_KINDS: readonly ["types", "guide", "practice", "summary"];
export type AskContext = { subject?: string; subjectId?: string; topic?: string; topicId?: string; typeName?: string; typeId?: string; hasSummary?: boolean };
// AskField gana: onlyIf?: "hasSummary"
// ASK_FIELDS.summary: campos en este orden: modo (onlyIf "hasSummary"), extension, practicos, figuras, fuentes
export function visibleFields(kind: AskKind, context: AskContext): AskField[];
export function savedValues(kind: AskKind, values?: AskValues): AskValues; // cleanValues sin los campos con onlyIf
```

- **Valores y etiquetas de `ASK_FIELDS.summary`** (para los e2e y `describeRequest`):
  - `modo`: «Qué hacer con el resumen actual»; `ampliar` «Ampliarlo» (por defecto), `rehacer` «Rehacerlo desde cero».
  - `extension`: «Extensión»; `corto` «Corto», `normal` «Normal» (por defecto), `completo` «Completo».
  - `practicos`: «Ejemplos prácticos»; `no` «Sin ejemplos», `algunos` «Alguno donde ayude» (por defecto), `muchos` «Uno por apartado».
  - `figuras`: «Figuras»; `si` «Con figuras si hacen falta» (por defecto), `no` «Sin figuras».
  - `fuentes`: «Qué leer»; `todo` «Teoría y boletines» (por defecto), `teoria` «Solo la teoría».
  - Las frases del mensaje son las de la tabla de la §2.2 de la spec, literales.
- **MCP**, las salidas exactas:
  - `ver_resumen_tema({ topic_id })` devuelve `{ tema: string, asignatura: string, resumen: string | null, actualizado: string | null, figuras: Array<{ id, descripcion, markdown, en_el_resumen: boolean }>, archivos: Array<{ id, nombre, tipo, estado, leido: boolean }>, contenidos: string[] }`. Si el tema no existe o es ajeno: `{ error: "Tema no encontrado" }`, sin lanzar.
  - `guardar_resumen_tema({ topic_id, resumen })` devuelve `{ mensaje: "Resumen guardado y avisado al móvil.", aviso?: string }`. El `aviso` contiene cada uuid que falta. Si hay error: `{ error: string }`, sin lanzar.
  - `guardar_figura_recorte` y `guardar_figura_dibujo` aceptan `topic_id?` y `exercise_type_id?`. Devuelven `SavedFigure`; los errores se **lanzan**, como hoy (`rejects.toThrow`).
  - `asignatura`: cada `temas[i]` tiene `tiene_resumen: boolean` y `resumen_actualizado: string | null`, y no tiene la clave `resumen`.
  - El aviso de `notify` tiene `kind: "claude"`; título «Claude ha resumido «T»» o «Claude ha actualizado el resumen de «T»»; cuerpo «Ya lo tienes en la pestaña Resumen del tema.»; url `/estudios/asignatura/<subject_id>?tema=<topic_id>&apartado=resumen`.
- **UI** (textos y roles para los e2e):
  - pestañas del tema, en la `tablist` «Apartados de <título>»: `tab` «Archivos», «Tipos», «Contenidos», «Resumen»;
  - texto vacío «Aún no hay resumen de este tema.» (inicio) y «Sube antes la teoría en Archivos: es de donde lo saca Claude.»;
  - botones «Pedir a Claude» (sin resumen) y «Pedir cambios a Claude» (con resumen), que abren el `dialog` «Pedir a Claude»;
  - fecha: «Actualizado el 3 dic» (`formatShortDay`);
  - URL `?tema=<id>&apartado=resumen`.

## Orden de ejecución
```
Paso de tests → T1 → (T2 ∥ T5) → T3 → (T4 ∥ T6) → T7 → T8
```
- **T2 ∥ T5:** no comparten archivos. T2 toca `figure-input.ts`, `figures.ts` y `tools.ts` (solo las herramientas de figuras); T5, `ask.ts`, `ask-actions.ts` y `ask-claude.tsx`. T5 también puede ir en paralelo con T3 (T3 no toca ningún archivo de T5).
- **T3 después de T2:** usa `figureIds` y `figureUrlsById`. Es el único que toca `actions.ts` y `queries.ts`.
- **T4 ∥ T6:** T4 solo toca `tools.ts`; T6, `topic-item.tsx`, `tabs.tsx` y la página. T4 necesita T2 (`tools.ts` en serie) y T3. T6 necesita T3 (`summaryFigures`) y T5 (`AskClaude` con `summary`).
- **T7 después de T6:** tocan los mismos dos archivos (`page.tsx` y `topic-item.tsx`).
- **T8** puede empezar al terminar T4 y en paralelo con T7 (solo docs). Lo cierra todo.
- **Archivos sensibles:**
  - `tools.ts`: T2 (herramientas de figuras) y luego T4 (resto), en serie;
  - `figures.ts` y `figure-input.ts`: solo T2;
  - `actions.ts` y `queries.ts`: solo T3;
  - `ask.ts`: solo T5;
  - `topic-item.tsx`: T6 y luego T7, en serie.

## Plan de tests
Los tests se escriben antes (paso de tests) y el implementador no los toca.
- **Archivos nuevos:**
  - `tests/integ/figuras-tema.test.ts`;
  - `tests/integ/resumen-tema.test.ts`;
  - `tests/e2e/flujos/resumen-tema.spec.ts`.
- **Archivos que crecen:**
  - `src/features/estudios/ask.test.ts`;
  - `src/features/estudios/figure-input.test.ts`;
  - `tests/unit/schemas.test.ts`;
  - `tests/integ/ask.test.ts`.
- **Cómo se escriben:**
  - **Integración:** como `figures.test.ts` y `ask.test.ts`, con `createTestUser()`, `runAsUser(email, …)`, `insertMinimal`, y las herramientas llamadas con `tool.run(tool.input.parse(args))`. `quietOff` en el usuario que recibe avisos. Las figuras que deben firmarse se crean con las herramientas, para que el PNG exista en Storage; las filas sueltas solo sirven para el `check`.
  - **e2e:** como `figuras.spec.ts` y `pedir-claude.spec.ts`, con el usuario desechable, `sembrar()` **antes** de navegar, `abrirTema`, `sheet(page, "Pedir a Claude")` y `route("https://claude.ai/**")` para que no salga de la app. Solo en `movil`.

| CA | Test | Nivel | Archivo previsto |
|----|------|-------|------------------|
| CA-1 | `buildPrompt("summary", { subject: "Grafos", topic: "Árboles", topicId: "T", hasSummary: false }, { modo: "rehacer" })` empieza por «Con root:» y contiene «topic_id T», `ver_resumen_tema`, `guardar_resumen_tema`, las frases de `fuentes: todo`, `extension: normal`, `practicos: algunos` y la de `figuras: si` (con `ver_pagina`, `guardar_figura_recorte`, `guardar_figura_dibujo`). No contiene la frase de `ampliar`, la de `rehacer` ni «undefined» | unit | `src/features/estudios/ask.test.ts` |
| CA-2 | Con `hasSummary: true`: (1) `modo: ampliar` → su frase; (2) `rehacer` → «Hazlo de nuevo desde cero.»; (3) `figuras: no, fuentes: teoria, extension: corto, practicos: no` + extra «solo el 3» → las tres frases literales y «Además: solo el 3», sin `ver_pagina`; (4) `extension: completo, practicos: muchos` → sus dos frases | unit | `src/features/estudios/ask.test.ts` |
| CA-3 | `Object.keys(cleanValues("summary", { extension: "xx", otra: "y" }))` es `["modo","extension","practicos","figuras","fuentes"]` y `extension` es `"normal"`. `savedValues("summary", { modo: "rehacer" })` no tiene `modo`. `describeRequest("summary", {}, "")` es «Normal». `describeRequest("summary", { extension: "completo", practicos: "muchos", modo: "rehacer" }, "lo del apartado 3")` es «Completo · Uno por apartado · lo del apartado 3». `visibleFields("summary", { hasSummary: true/false })` trae `modo` o no. El caso de la guía que ya existe sigue igual | unit | `src/features/estudios/ask.test.ts` |
| CA-4 | `figureIds` con el Markdown del CA (uuid1, uuid2, uuid1 repetido, `figura:no-es-uuid`, enlace http) da `[uuid1, uuid2]`; un uuid en mayúsculas y otro igual en minúsculas sale una vez. Esquema de `guardar_resumen_tema`: rechaza `""`, `"   "`, 50 001 letras y `topic_id: "123"`, y acepta 50 000. La lista exacta (`toEqual`) de herramientas citadas en el test de `schemas.test.ts:37-56` pasa a incluir el kind `"summary"`, `guardar_resumen_tema` y `ver_resumen_tema` (orden alfabético), y todas existen en `MCP_TOOLS` | unit | `src/features/estudios/figure-input.test.ts` (`figureIds`) y `tests/unit/schemas.test.ts` (esquema y lista) |
| CA-5 | Tema propio sin resumen: `guardar_resumen_tema` «uno» → `summary` «uno», `summary_at` no nulo, un aviso `claude` con el título «Claude ha resumido «T»» y la url con `?tema=…&apartado=resumen`; luego «dos» → `summary` «dos», `summary_at` mayor o igual que el anterior y un aviso nuevo «Claude ha actualizado el resumen de «T»» | integ | `tests/integ/resumen-tema.test.ts` |
| CA-6 | Tema de A: B llama a las dos herramientas y recibe `{ error: "Tema no encontrado" }`. El `summary` de A sigue igual y no hay avisos nuevos de A ni de B (cuenta de `notifications` antes y después, con el `db` de cada uno) | integ | `tests/integ/resumen-tema.test.ts` |
| CA-7 | Tema con dos figuras de tema (`guardar_figura_dibujo` con `topic_id`), un archivo de teoría (insertado, con `content_source` puesto) y dos contenidos, y un resumen que cita solo la primera: `ver_resumen_tema` devuelve `resumen`, `actualizado`, las dos figuras con `markdown` = `![desc](figura:<id>)` y `en_el_resumen` true y false, el archivo con `id` y `leido: true`, y `contenidos` con los dos títulos. En otro tema sin resumen, `resumen` y `actualizado` son `null` | integ | `tests/integ/resumen-tema.test.ts` |
| CA-8 | Resumen que cita una figura existente de A y un `randomUUID()`: se guarda y `aviso` contiene el uuid inexistente y no el existente | integ | `tests/integ/resumen-tema.test.ts` |
| CA-9 | Con `topic_id`, recorte del PDF (`tests/e2e/fixtures/boletin.pdf`, como en `figures.test.ts`) y dibujo: PNG en `<id>/figuras/`, fila con `topic_id` y `exercise_type_id` nulo, y `markdown` correcto. Con los dos ids, sin ninguno, o con el tema de B: `rejects.toThrow` con el mensaje esperado, y la cuenta de filas y de archivos no cambia. Recorte sin ids y con `file_id: randomUUID()`: «Indica exercise_type_id o topic_id» (no «Archivo no encontrado») | integ | `tests/integ/figuras-tema.test.ts` |
| CA-10 | Con `a.db`, insertar en `study_figures` (rutas únicas): solo `exercise_type_id` → ok; solo `topic_id` → ok; los dos → error; ninguno → error | integ | `tests/integ/figuras-tema.test.ts` |
| CA-11 | Usuario propio: asignatura con tema 1 (una figura de tema y un tipo con una figura) y tema 2 (una figura de tema), todas con las herramientas. `deleteExerciseType` (redirect): quedan 2 archivos. `deleteTopic(tema1)`: queda 1. `deleteSubject` (redirect): 0 en `<id>/figuras` | integ | `tests/integ/figuras-tema.test.ts` |
| CA-12 | Tema con resumen «… MARCA-011 …», sin dominio y con un examen a `addDays(todayISO(), 5)`. `JSON.stringify` de `asignatura` y de `resumen_de_hoy` no contiene «MARCA-011»; `asignatura` trae `tiene_resumen: true`, `resumen_actualizado` no nulo y ningún tema con la clave `resumen`. Comprueba antes que el tema sale en las prioridades de `resumen_de_hoy` | integ | `tests/integ/resumen-tema.test.ts` |
| CA-13 | `saveRequest("summary", { extension: "completo", modo: "ampliar" }, "")` y luego con `modo: "rehacer"`: `getClaudeRequests()` tiene una sola fila `summary` sin `modo` en `options`. Insertar con `a.db` una fila `kind: "otra"` da error | integ | `tests/integ/ask.test.ts` (nuevo `describe`) |
| CA-14 | Tema de A cuyo resumen cita una figura de tema de A, una de un tipo de A, una de B (todas con las herramientas) y `figura:no-es-uuid`. `getSubjectDetail` como A no lanza y `summaryFigures` tiene exactamente las dos de A. `guardar_resumen_tema` con ese texto guarda y su `aviso` contiene el uuid de B y no los de A | integ | `tests/integ/resumen-tema.test.ts` |
| CA-15 | Sembrar asignatura y tema sin resumen ni archivos; abrir el tema. En la `tablist` «Apartados de …», «Resumen» va justo después de «Contenidos». Al pulsarla salen los dos textos. «Pedir a Claude» abre la hoja con las etiquetas Extensión, Ejemplos prácticos, Figuras y Qué leer, sin «Qué hacer con el resumen actual». «Ver el mensaje» contiene el id del tema y `guardar_resumen_tema` | e2e | `tests/e2e/flujos/resumen-tema.spec.ts` |
| CA-16 | Sembrar el tema 1 con `summary` (`## Título`, `$x^2$`, `![Grafo del tema](figura:<id>)` con PNG subido y fila `study_figures` con `topic_id`, y `![Figura perdida](figura:<uuid>)`) y `summary_at: "2026-12-03T10:00:00Z"`; y el tema 2 con `summary` y `summary_at` nulo. En el tema 1: «Actualizado el 3 dic», el encabezado, `.katex` visible, la imagen «Grafo del tema» con `naturalWidth` > 0, «[Figura perdida]», y «Pedir cambios a Claude» abre una hoja con «Qué hacer con el resumen actual». En el tema 2: el texto, sin «Actualizado». En los dos `tabpanel` no hay botones /editar\|borrar/i | e2e | `tests/e2e/flujos/resumen-tema.spec.ts` |
| CA-17 | En `movil`, la `tablist` «Apartados de …» del tema visible tiene las pestañas `["Archivos","Tipos","Contenidos","Resumen"]`, y `scrollWidth <= clientWidth` (`evaluate`) | e2e | `tests/e2e/flujos/resumen-tema.spec.ts` |
| CA-18 | Asignatura con temas A y B (B con resumen). `goto(…?tema=<B>&apartado=resumen)`: la pastilla de B tiene `aria-selected="true"`, y su pestaña «Resumen» también, con el texto visible. `goto(…?tema=<randomUUID>&apartado=nada)`: no sale «Algo ha fallado» y la pestaña «Tipos» del tema visible está seleccionada | e2e | `tests/e2e/flujos/resumen-tema.spec.ts` |

Tests que ya existen y cambian en el paso de tests:
- `tests/unit/schemas.test.ts:37-56`: la lista exacta crece con dos herramientas y el kind `summary` (cambio querido de un test de la spec 002).
- `tests/integ/figures.test.ts`: no cambia y debe seguir en verde, porque la firma de las herramientas sigue aceptando `exercise_type_id`. Los cambios de firma de `saveCrop` y `saveDrawing` no le afectan, porque llama a las herramientas.
- e2e que miran las pestañas del tema: ninguno usa «Tipos de ejercicio» (comprobado). `estudios.spec.ts:111` usa `/^Archivos/` y sigue valiendo.

## Migraciones de BD
- Una sola: `supabase/migrations/20261207000000_resumen_tema.sql` (T1), posterior a `20261206000000_temas_examen_dominio_auto.sql`. Va antes de cualquier código que use `study_figures.topic_id` o `kind = 'summary'`.
- Orden dentro del archivo: `study_figures` (relajar `not null`, la columna, el `check`, el índice) → `claude_requests` (cambiar el `check`) → el `comment`.
- **Compatible con el código actual:** las filas de hoy tienen `exercise_type_id`, así que cumplen el `check`, y los `kind` actuales siguen valiendo.
- **Reversibilidad:** no hay migraciones de bajada. Deshacerla sería otra migración que:
  1. borre (o reasigne) las figuras con `topic_id`, junto con sus archivos de Storage;
  2. quite el `check`, el índice y la columna;
  3. vuelva a poner `not null`;
  4. borre las filas `summary` de `claude_requests` y restaure el `check` viejo.

  Los resúmenes (`topics.summary`) no dependen de ella.
- **Producción:** el usuario la aplica a mano en Supabase **antes** de subir a `main`. Antes, comprueba el nombre del `check` y, después, la columna, con las consultas de la §6 de la spec. Luego hay que reconectar el conector de Claude.

## Decisiones pendientes
El usuario delegó estas decisiones de implementación en el planificador (2026-12-05).

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-P1 | ¿Dónde vive `SummaryInput`? | (a) `summary-input.ts` nuevo y puro; (b) en `figure-input.ts` | (a): lo usan la acción, la herramienta y el unit sin `server-only`, y no obliga a T3 a tocar un archivo de T2 (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P2 | ¿Cómo reciben `saveCrop` y `saveDrawing` el dueño? | (a) un primer argumento `FigureOwner = { exerciseTypeId?, topicId? }`; (b) dos funciones nuevas para el tema | (a): una sola ruta con la comprobación «uno de los dos» delante; las herramientas pasan lo que reciben (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P3 | ¿Dónde van los tests de figuras del tema? | (a) `tests/integ/figuras-tema.test.ts` nuevo; (b) más `describe` en `figures.test.ts` | (a): `figures.test.ts` sigue intacto como prueba de que no se rompe lo de la 004 (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P4 | ¿Quién calcula `summaryFigures` en `getSubjectDetail`? | (a) T3, el único que toca `queries.ts`; (b) T6, junto con la pantalla | (a): `queries.ts` y `actions.ts` quedan en una sola tarea y T6 solo pinta (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P5 | ¿El enlace `?tema=&apartado=` va en la misma tarea que la pestaña? | (a) tarea aparte (T7), en serie tras T6; (b) dentro de T6 | (a): T6 ya trae tres archivos y el build de Cache Components; separado es más fácil de revisar y de deshacer (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P6 | ¿Cómo se comparan los ids de figura en mayúsculas o minúsculas? | (a) se guardan tal como vienen y se comparan con `toLowerCase()` en los dos lados; (b) se pasan todos a minúsculas | (a): `<Markdown>` busca el id literal en el mapa, así que el mapa tiene que llevar la clave tal como se cita (lo fijó el coordinador en la spec) (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P7 | ¿Qué muestra la pestaña si `summary` solo tiene espacios? | (a) el estado vacío (`summary?.trim()`); (b) el texto vacío | (a): coherente con `tiene_resumen` y `hadSummary`, que usan `trim()` (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-P8 | ¿Los e2e de la pestaña corren también en `escritorio`? | (a) solo `movil`, como todos los flujos (D-014); (b) también `escritorio` | (a): es la convención, y CA-17 es justamente del iPhone (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |

## Riesgos de implementación
- **Las cuatro pestañas no caben ni con «Tipos» y 16 px.** Lo mide CA-17, en e2e, que no corre sin Docker. T6 deja preparado el plan B (13 px por debajo de `md`). Si no hay Docker, el implementador lo mide a mano una vez en el navegador con el viewport del iPhone 15 (393 px) antes de cerrar T6.
- **Tests escritos antes rompen `tsc` y el unit en la rama** (imports que aún no existen) hasta T5 y T4. Es lo esperado. CI corre en cada push: no hay que hacer push de la rama hasta que T4 y T5 estén hechas, o se acepta CI en rojo en la rama mientras tanto.
- **`tools.ts` lo tocan dos tareas** (T2 y T4). Van en serie, y T2 se limita a las dos herramientas de figuras.
- **`saveCrop` cambia de orden y de firma**, y puede romper el comportamiento de la spec 004. Se mitiga con `figures.test.ts`, que no se toca y tiene que seguir en verde, y con CA-9 (la comprobación va antes de `loadPage`).
- **`TopicBase` en `loadStudyBase` rompe algún consumidor.** Todos los usos están en `queries.ts` (comprobado con búsqueda), así que `tsc` lo detecta dentro de T3. CA-12 comprueba que el texto no sale por `resumen_de_hoy`.
- **`figureUrlsById` firma rutas cuyo archivo no existe** (filas sembradas sin PNG). `signPaths` las deja fuera, así que salen como texto. En integración, las figuras se crean con las herramientas; en e2e (CA-16), se sube el PNG como en `figuras.spec.ts`.
- **`searchParams` en la ficha rompe Cache Components** (se leen fuera de `<Suspense>`). T7 los lee en `Subject`, dentro del `<Suspense>` que ya existe, y pasa strings al `…View` cacheado, como `CalendarView`. Se pasa `npm run build`.
- **`gap-4` cambia todas las pestañas subrayadas** (también las del tipo de ejercicio). Es intencionado y pequeño; los e2e de esas pantallas no miden anchos.
- **Los avisos de CA-5 y CA-6 dependen de «No molestar»:** el aviso se guarda siempre, aunque el push no salga. Se usa `quietOff` como en `ask.test.ts` y se comprueba la fila de `notifications`, no el push.
- **Integración y e2e sin ejecutar** (sin Docker). Se escriben copiando la forma de los vecinos (`figures.test.ts`, `ask.test.ts`, `figuras.spec.ts`, `pedir-claude.spec.ts`). Hay que pasarlos en local en cuanto haya Docker, antes de dar la spec por cerrada.
- **Producción: migración olvidada o conector sin reconectar.** T8 deja en `CLAUDE.md` el orden de la §6 de la spec. El cierre de la spec recuerda: aplicar la migración, comprobarla, subir a `main` y reconectar el conector.
