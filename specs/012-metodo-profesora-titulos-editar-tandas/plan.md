# Plan 012 — Método de la profesora, títulos de tandas y tandas editables por Claude

> Estado: aprobado · Spec: `spec.md` · Rama: `feat/012-teoria-profesora-titulos-editar-tandas`

Decisiones que respeta:
- **D-034 a D-037**, que se registran en `docs/decisiones.md` al aprobar el plan. Si al llegar a T6 aún no están, las añade T6.
  - **D-034 · Método en la guía:** columnas `exercise_types.guide_method` y `guide_source`. Con `profesora`, la fuente es obligatoria. Con `claude`, Claude lo resuelve a su manera. «La teoría de la profesora» son los archivos del tema más la guía docente. Las guías antiguas se quedan sin etiqueta (DP-2, DP-4, DP-10).
  - **D-035 · Título obligatorio en `crear_practica`:** solo llevan título las tandas, que no se renombran en la app. Las antiguas salen como «Tanda N» (DP-3, DP-5, DP-7).
  - **D-036 · Edición de tandas conservando respuestas:** `editar_practica` recibe la lista completa y conserva las respuestas de lo que no cambia. No cambia la modalidad. «Pedir cambios a Claude» no se guarda en «Usados antes» (DP-1, DP-8, DP-9).
  - **D-037 · Reabrir la tanda:** si una tanda terminada queda con algo sin responder tras editarla, se reabre (sin `finished_at`, `correct` ni `total`) y el estado del tipo no cambia (DP-6).
- **DP-1 a DP-10 de la spec**, todas decididas. Este plan no las reabre.
- **Las anteriores:**
  - D-020: en CI, solo lint, tipos y unit.
  - D-021 y D-031: «Usados antes» no cambia; `edit_practice` no entra en `SAVED_KINDS` y el `check` de `claude_requests` no se toca.
  - D-022: la IA es solo Claude.
  - D-024: la ficha del tipo mantiene sus pestañas Guía · Practicar · Tandas; solo se añaden el chip y el título.
  - D-029: una tanda reabierta deja de contar para el dominio, sin tocar `mastery.ts`, que ya filtra por `finished_at`.
  - D-033: `Markdown` no cambia.

Ninguna tarea contradice una decisión registrada. La DP-P7 de este plan, si se elige (a), **precisa** la §2.3 y el CA-14 de la spec: el estado del tipo solo se recalcula si la tanda editada es la última terminada de su tipo. Está explicado en la DP-P7.

**Requiere diseño: no.** Lo confirma la §9 de la spec: no hay pantallas nuevas. Los cambios son un `Chip` y una línea sobre la guía, el título como línea principal de cada tanda y un `AskClaude` más en la cabecera de la tanda, todo con primitivas que ya existen.

**Verificación ligera** (memoria del proyecto):
- Cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`.
- La integración se escribe en el paso de tests, pero no se ejecuta porque no hay Docker. Las órdenes marcadas con *(Docker)* son las que hay que pasar cuando lo haya.
- **No hay e2e nuevos** (DP-P10). Lo que se ve en pantalla (CA-6, CA-9 y el botón de CA-17) se prueba en unit con funciones puras (`guideMethodInfo`, `practiceSetTitle`). El implementador además lo mira una vez en el navegador.
- En CI solo corren lint, tipos y unit (D-020).

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Migración, tipos, catálogo y esquemas puros. Migración con `practice_sets.title`, `exercise_types.guide_method` y `guide_source`. `GUIDE_METHODS` y `GuideMethod`. Campos nuevos en `ExerciseType` y `PracticeSet`. `practice-input.ts` nuevo: `PracticeItemInput` (se mueve desde `practice.ts`), `PracticeTitleInput`, `GuideSourceInput`, `checkItems` e `itemFields`. `insertPractice` usa `checkItems` e `itemFields`, sin cambiar lo que hace | `supabase/migrations/20261208000000_metodo_guia_titulos_tandas.sql` (nuevo), `src/lib/types.ts`, `src/lib/constants.ts`, `src/features/estudios/practice-input.ts` (nuevo), `src/features/estudios/practice.ts` (**solo** mover el esquema, reexportarlo y usar `checkItems`/`itemFields` en `insertPractice`) | CA-5 y CA-8 (parte de BD); prepara CA-4, CA-8 y CA-13 | — | no (va la primera) | `npx tsc --noEmit`; `npm run lint`; `npm run test:unit -- tests/unit/schemas.test.ts src/features/estudios/practice-input.test.ts`; *(Docker)* `npm run db:reset` + `npm run test:env` + `npm run test:integ -- tests/integ/practica-claude.test.ts -t "BD"` y `tests/integ/rls.test.ts` |
| T2 | «Pedir a Claude»: las tres frases fijas nuevas (tipos, guía y tanda), `AskKind` con `"edit_practice"`, `AskContext` con `setId` y `setTitle`, `ASK_FIELDS.edit_practice`, `EDIT_CHANGE` y `needsExtra` (DP-P4). `SAVED_KINDS` no cambia | `src/features/estudios/ask.ts` | CA-1, CA-2, CA-3, CA-17 (mensaje), CA-18 | T1 (solo por orden de la rama; no usa nada de T1) | sí, con T3, T4 y T5a | `npm run test:unit -- src/features/estudios/ask.test.ts tests/unit/schemas.test.ts` (la lista de CA-18 se pone en verde con T5b); `npx tsc --noEmit`; `npm run lint` |
| T3 | Método de la guía: `saveGuide(typeId, guide, method, source)`; `guardar_guia` con `metodo` y `fuente`; `resultados_practica` con `metodo_guia` y `fuente_guia`; descripciones de `guardar_tipos_ejercicio` y `guardar_guia`; `guideMethodInfo` (pura); `MethodBadge` en el panel Guía | `src/features/estudios/actions.ts` (**solo** `saveGuide`), `src/features/mcp/tools.ts` (**solo** `guardar_tipos_ejercicio`, `guardar_guia` y las dos claves nuevas de `resultados_practica`), `src/features/estudios/logic.ts` (**solo** `guideMethodInfo`), `src/features/estudios/components/method-badge.tsx` (nuevo), `src/app/(app)/estudios/ejercicio/[id]/page.tsx` (**solo** `guidePanel`) | CA-4, CA-5, CA-6, CA-7 | T1 | sí, con T2 y T5a | `npm run test:unit -- src/features/estudios/logic.test.ts tests/unit/schemas.test.ts`; `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run test:integ -- tests/integ/practica-claude.test.ts -t "método" tests/integ/ask.test.ts` |
| T4 | Títulos: `practiceSetTitle` (pura); `insertPractice(…, title)`; `createPractice(…, title)`; `crear_practica` con `titulo` y el aviso nuevo; `practiceHistory` con `id` y `titulo`; `viewPractice` (tanda, ejercicios, tipo, tema y número `N`), que usa `getPracticeView`; lista de tandas con título y «Modalidad · fecha»; cabecera de la tanda con el título (DP-P5) | `src/features/estudios/logic.ts` (**solo** `practiceSetTitle`), `src/features/estudios/practice.ts`, `src/features/estudios/actions.ts` (**solo** `createPractice`), `src/features/mcp/tools.ts` (**solo** `crear_practica`), `src/features/estudios/queries.ts` (**solo** `getPracticeView`), `src/app/(app)/estudios/ejercicio/[id]/page.tsx` (**solo** `setsPanel`), `src/app/(app)/estudios/practica/[id]/page.tsx` (**solo** `PageHeader`) | CA-8, CA-9, CA-10 | T1, T3 (mismos archivos: `actions.ts`, `tools.ts`, `logic.ts`, la ficha del tipo) | sí, con T2 y T5a | `npm run test:unit -- src/features/estudios/logic.test.ts tests/unit/schemas.test.ts`; `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run test:integ -- tests/integ/practica-claude.test.ts -t "títulos"` |
| T5a | Reconciliación pura de la edición: `PracticeEditItemInput`, `PracticeEditInput`, `planPracticeEdit` y `editOutcome` | `src/features/estudios/practice-edit.ts` (nuevo) | CA-12, CA-13, CA-14 (reglas puras); prepara CA-15 | T1 (`practice-input.ts`) | sí, con T2, T3 y T4 | `npm run test:unit -- src/features/estudios/practice-edit.test.ts`; `npx tsc --noEmit`; `npm run lint` |
| T5b | La edición en el servidor y en el MCP: `editPractice` en `practice.ts`; `updatePractice` por `mutate()`; herramientas `ver_practica` y `editar_practica` con su aviso; botón «Pedir cambios a Claude» en la cabecera de la tanda; `needsExtra` en `AskClaude` (DP-P4) | `src/features/estudios/practice.ts` (**solo** `editPractice`), `src/features/estudios/actions.ts` (**solo** `updatePractice`), `src/features/mcp/tools.ts` (**solo** `ver_practica` y `editar_practica`), `src/app/(app)/estudios/practica/[id]/page.tsx` (**solo** `actions` de `PageHeader`), `src/features/estudios/components/ask-claude.tsx` (**solo** la condición `empty`) | CA-11, CA-12, CA-13, CA-14, CA-15, CA-16, CA-17 (botón), CA-18 (herramientas) | T2, T4, T5a | no (va después de T4, con los mismos archivos) | `npm run test:unit` (todo, con `schemas.test.ts` en verde); `npx tsc --noEmit`; `npm run lint`; *(Docker)* `npm run test:integ -- tests/integ/practica-claude.test.ts tests/integ/mcp.test.ts` |
| T6 | Docs: `CLAUDE.md` (método de la guía, títulos, `ver_practica` y `editar_practica`, la migración y el kind `edit_practice` fuera de «Usados antes»), `docs/decisiones.md` (D-034 a D-037, si faltan), `ESTADO.md` (fila 012) y la fila #15 de `docs/backlog.md` | `CLAUDE.md`, `docs/decisiones.md`, `ESTADO.md`, `docs/backlog.md` | — | T5b | no (la última) | Leerlo; `npm run lint` |

Al final, con todo integrado, pasan `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`. Se recomienda `npm run build` una vez, porque cambian dos páginas, aunque no hay lecturas nuevas fuera del `…View` cacheado. Con Docker, además `npm test` y `npm run test:e2e -- tests/e2e/flujos/estudios-directo.spec.ts tests/e2e/flujos/figuras.spec.ts tests/e2e/flujos/pedir-claude.spec.ts`: son los flujos que ya pasan por estas pantallas y no deben romperse.

### Detalle de cada tarea

**T1 — Migración, tipos, catálogo y esquemas puros**
- **Migración** `20261208000000_metodo_guia_titulos_tandas.sql`:
  - lleva exactamente el SQL de la §6 de la spec (`practice_sets.title` con su `check`, `guide_method` y `guide_source` con los suyos, y el `comment`);
  - no edita ninguna migración aplicada;
  - no crea tablas ni enums: `tests/support/tables.ts`, `rls.test.ts` y `catalogos.test.ts` no cambian.
- `src/lib/constants.ts`, junto a `PRACTICE_MODES`:
  ```ts
  export const GUIDE_METHODS = catalog({
    profesora: { label: "Método de la profesora", tone: "study" },
    claude: { label: "Método Claude", tone: "acc" },
  });
  export type GuideMethod = keyof typeof GUIDE_METHODS;
  ```
  Es un `check` de Postgres, no un enum, así que no entra en `PAIRS`.
- `src/lib/types.ts`:
  - `ExerciseType` gana `guide_method: GuideMethod | null` y `guide_source: string | null`;
  - `PracticeSet` gana `title: string | null`.
- `src/features/estudios/practice-input.ts` es nuevo, puro y sin `server-only` (DP-P1):
  - `PracticeItemInput` se mueve aquí sin cambios. `practice.ts` lo reexporta (`export { PracticeItemInput } from "./practice-input"` y el tipo), así que los imports de `tools.ts`, `actions.ts` y `schemas.test.ts` siguen valiendo.
  - `PracticeTitleInput`, `GuideSourceInput`, `GUIDE_SOURCE_REQUIRED`, `checkItems` e `itemFields`, con los contratos de abajo.
- `practice.ts`:
  - `insertPractice` llama a `checkItems` (si da mensaje, `fail(mensaje)`) e `itemFields`;
  - mismos mensajes y mismas filas que hoy;
  - no se toca nada más.

**T2 — «Pedir a Claude»**
- Frases fijas nuevas, **literales**, de la §5 de la spec, en constantes `TYPES_METHOD`, `GUIDE_METHOD` y `PRACTICE_METHOD`. Dónde va cada una:
  - **tipos:** justo después de «…(con los números de ejercicio de cada uno).» y antes de «Mira sobre todo…» o «Después guárdalos con guardar_tipos_ejercicio.»;
  - **guía:** justo después de «Lee la teoría y el boletín con leer_archivo.» y antes de la frase de `LEVEL`;
  - **tanda:** justo antes de «Guárdala con crear_practica.».
- `AskKind` suma `"edit_practice"`, y `AskContext` suma `setId?: string` y `setTitle?: string`.
- `ASK_FIELDS.edit_practice = [select("cambio", "Qué quieres cambiar", "texto", {…}), FIGURES_FIELD]`, con las etiquetas de la tabla de la §2.4 de la spec en ese orden: `texto`, `facil`, `dificil`, `errores` y `nuevos`.
- Mapa `EDIT_CHANGE`, con las frases literales de la tabla de la §5.
- `buildPrompt("edit_practice")`, con el mensaje literal de la §2.4:
  ```
  Con root: cambia la tanda «${setTitle}» (practice_set_id ${setId}) del tipo «${typeName}» del tema «${topic}» de ${subject} (exercise_type_id ${typeId}). Mírala antes con ver_practica. ${EDIT_CHANGE[cambio]} Edítala con editar_practica mandando la lista completa: conserva el id de los ejercicios que no cambian para que no pierda mis respuestas. No cambies la modalidad. Mantén el método de la guía del tipo.${figures}
  ```
  - `figures` es la constante `FIGURES` de siempre (DP-P3).
  - El texto libre va con «Además:», como en las demás.
- `needsExtra(kind, values)`: es `true` con `subject` y con `edit_practice` + `cambio: "texto"` (DP-P4). Va aquí para poder probarla en unit; T5b la usa en `AskClaude`.
- `SAVED_KINDS`, `SaveRequestInput`, `describeRequest`, `cleanValues`, `visibleFields` y `savedValues` no cambian.

**T3 — Método de la guía**
- `actions.ts` › `saveGuide(typeId, guide, method, source?)`, todo dentro de `mutate()` y con `invalid()`, en este orden:
  1. guía vacía → «La guía está vacía»;
  2. método que no está en `GUIDE_METHODS` → «Método no válido»;
  3. `source?.trim() || null`; si pasa de 300 → el mensaje de `GuideSourceInput`;
  4. `profesora` sin fuente → `GUIDE_SOURCE_REQUIRED`;
  5. `update({ guide, guide_at, guide_method: method, guide_source: source })`. Siempre escribe los dos campos: al sustituir, una guía `claude` sin fuente deja `guide_source` en `null` (CA-5).
- `tools.ts`:
  - **`guardar_guia`:**
    - entrada `{ exercise_type_id, guia, metodo: z.enum(keysOf(GUIDE_METHODS)), fuente: GuideSourceInput.optional() }`;
    - la regla «fuente obligatoria con profesora» **no** va en zod: la comprueba `saveGuide` y `run` devuelve `{ error }` antes de avisar (CA-4);
    - la descripción explica `metodo`, `fuente` (archivo y página) y que `claude` es solo para cuando la profesora no lo explica.
  - **`guardar_tipos_ejercicio`:** la descripción pide agrupar como la profesora, tras leer la teoría y la guía docente.
  - **`resultados_practica`:** suma `metodo_guia: type.guide_method` y `fuente_guia: type.guide_source`. Las claves de las tandas son de T4.
- `logic.ts` › `guideMethodInfo(method, source)` (contrato abajo).
- `components/method-badge.tsx` (Server Component): pinta `guideMethodInfo` con `Chip` y las líneas en `text-[13px] text-muted`. Si devuelve `null`, no pinta nada.
- `ejercicio/[id]/page.tsx`: en `guidePanel`, `<MethodBadge method={type.guide_method} source={type.guide_source} />` encima de `<Markdown>`, solo si hay guía.

**T4 — Títulos**
- `logic.ts` › `practiceSetTitle(set, number)`.
- `practice.ts`:
  - `insertPractice(supabase, typeId, mode, items, title)` guarda `title` en el `insert` de `practice_sets`;
  - `practiceHistory`: cada tanda suma `id` y `titulo: practiceSetTitle(s, índice + 1)`. Va de la más antigua a la más nueva, así que N es el índice más 1 (DP-P6);
  - `viewPractice(supabase, setId)` es nueva (contrato abajo). Lee la tanda (o `null`); en paralelo, los ejercicios por `position`, `loadExerciseType` y el número N (cuántas tandas del tipo tienen `created_at <=` el de esta, con `count: "exact", head: true`).
- `actions.ts` › `createPractice(typeId, mode, items, title)`:
  - valida `title` con `PracticeTitleInput.safeParse` y devuelve `{ error }` con el primer mensaje;
  - pasa el título recortado a `insertPractice`.
- `tools.ts` › `crear_practica`:
  - entrada con `titulo: PracticeTitleInput.describe("Título corto que distinga la tanda, p. ej. «Test de Kruskal 1»")`;
  - aviso con el título nuevo (contrato abajo).
- `queries.ts` › `getPracticeView`: usa `viewPractice`, con `notFound()` si da `null`, y devuelve además `number`. `figures` y `next` no cambian.
- `ejercicio/[id]/page.tsx`, en `setsPanel`:
  - la línea principal es `practiceSetTitle(s, sets.length − i)`;
  - debajo, en `text-[13px] text-muted`, va «{Modalidad} · {fecha}»;
  - el resultado sigue a la derecha.
- `practica/[id]/page.tsx`: `PageHeader title={practiceSetTitle(set, number)}` y `eyebrow={`${PRACTICE_MODES[set.mode].label} · ${type.name}`}` (DP-P5).

**T5a — Reconciliación pura**
- `practice-edit.ts` es nuevo, puro y sin `server-only`. Solo importa `practice-input.ts`, `@/lib/constants` (tipos) y `@/lib/types` (tipos).
- `planPracticeEdit(mode, existing, incoming)`, en este orden:
  1. `checkItems(mode, incoming)`. Si falla, `{ error }`.
  2. Recorre `incoming` en orden. Un `id` que no está en `existing` da `{ error: "El ejercicio N lleva un id que no es de esta tanda" }`. Un `id` ya visto da `{ error: "El ejercicio N repite el id de otro ejercicio" }`.
  3. Para cada uno, `fields = itemFields(mode, item, posición)`:
     - **sin `id`** → va a `inserts`;
     - **con `id`, mismo `question` y mismas `options`** (comparación exacta, elemento a elemento; `null` igual a `null`):
       - si cambia `correct_option` y estaba respondido, va a `updates` con `correct: chosen_option !== null && chosen_option === correct_option nuevo`;
       - si no, va a `updates` solo con `fields`, y la respuesta se conserva;
     - **con `id` y otro `question` u otras `options`** → va a `updates` con `chosen_option: null, correct: null, answered_at: null`, y el id entra en `resets`.
  4. `deletes` son los ids de `existing` que no aparecen.
  5. `answers` es el `correct` de cada ejercicio después de la edición, en el orden nuevo (`null` en los nuevos y en los de `resets`).
- `editOutcome(answers, wasFinished)`:
  - si no estaba terminada → `{ kind: "abierta" }`;
  - si estaba terminada y no hay ningún `null` → `{ kind: "terminada", correct, total }`;
  - si no → `{ kind: "reabierta" }`.
- En desarrollo, las `opciones` y `correcta` que lleguen se ignoran (`itemFields` las deja en `null`), como hoy en `insertPractice`.

**T5b — La edición en el servidor y en el MCP**
- `practice.ts` › `editPractice(supabase, setId, input)`:
  1. Lee la tanda (`id, exercise_type_id, mode, title, finished_at, created_at`). Si no está, lanza `"Tanda no encontrada"`. Luego lee sus ejercicios.
  2. **Valida todo antes de escribir:** con `ejercicios`, llama a `planPracticeEdit`; si da error, lo lanza.
  3. Escribe en este orden: `updates` (uno a uno, por `id`), `inserts` (con `set_id`), `deletes` (`.in("id", …)`). Luego la tanda: `title` si viene, y además, según `editOutcome`:
     - `terminada` → `correct` y `total` (sin tocar `finished_at`);
     - `reabierta` → `finished_at: null, correct: null, total: null`.
  4. Si es `terminada`, actualiza el estado del tipo con `passed(correct, total)` según la DP-P7. Con (a), solo si ninguna otra tanda del tipo tiene un `finished_at` posterior.
  5. Si solo viene `titulo`, solo actualiza `title`, sin tocar ejercicios ni estado (CA-15). Los ejercicios se leen igual, para contar `pending`.
  6. Devuelve `EditedPractice`.
- `actions.ts` › `updatePractice(setId, input)`:
  - `PracticeEditInput.safeParse`;
  - sin `titulo` ni `ejercicios` → `invalid("No hay nada que cambiar: manda titulo o ejercicios")` (DP-P11);
  - luego `editPractice` dentro de `mutate()`;
  - devuelve `{ error } | { set: EditedPractice }`, como `saveTopicSummary`.
- `tools.ts`:
  - **`ver_practica`:**
    - entrada `{ practice_set_id: id }`;
    - `run` llama a `viewPractice` y, si da `null`, devuelve `{ error: "Tanda no encontrada" }`;
    - si no, la salida del contrato;
    - la descripción dice que los `id` sirven para `editar_practica`.
  - **`editar_practica`:**
    - entrada `z.object({ practice_set_id: id, ...PracticeEditInput.shape })`, sin `modalidad`;
    - `run`: `updatePractice`; si falla, `{ error }`; si no, `notify` y devuelve la salida del contrato;
    - la descripción explica la tabla de la §2.3 en una frase: «manda la lista completa; conserva el id de lo que no cambia; sin id es nuevo; lo que falte se borra; la modalidad no se cambia».
- `practica/[id]/page.tsx`: `PageHeader actions={<AskClaude kind="edit_practice" context={{ ...ctx, setId: set.id, setTitle: practiceSetTitle(set, number) }} label="Pedir cambios a Claude" />}`. Sale tanto si la tanda está terminada como si no.
- `ask-claude.tsx`: `const empty = needsExtra(kind, values) && !extra.trim()`, que sustituye a `kind === "subject" && …`. El aviso de `empty` dice «Escribe lo que necesitas para abrir Claude.» (el mismo de hoy). Es el único cambio en ese archivo (DP-P4).

**T6 — Docs**
- **`CLAUDE.md`:**
  - en «Estudiar con Claude», el método de la guía (`guide_method`, `guide_source`, chip), el título de las tandas («Tanda N»), `ver_practica` y `editar_practica` (conservar respuestas, reabrir) y «Pedir cambios a Claude» (`edit_practice`, que no se guarda);
  - en «Base de datos», la migración `…_metodo_guia_titulos_tandas.sql`;
  - en «MCP», las dos herramientas nuevas.
- **`docs/decisiones.md`:** D-034 a D-037, si faltan.
- **`ESTADO.md`:** la fila 012 y lo pendiente en producción: aplicar la migración, comprobarla, subir a `main` y reconectar el conector.
- **`docs/backlog.md`:** la fila #15.
- No toca código.

### Contratos para los tests
Los tests se escriben antes que el código y quedan bloqueados, así que estos nombres y formas los fija el plan. Hasta que termine cada tarea, `tsc` y el unit pueden estar en rojo en la rama por imports que aún no existen. Es lo esperado.

```ts
// src/lib/constants.ts
export const GUIDE_METHODS: { profesora: { label: "Método de la profesora"; tone: "study" }; claude: { label: "Método Claude"; tone: "acc" } };
export type GuideMethod = "profesora" | "claude";

// src/features/estudios/practice-input.ts (nuevo, puro)
export const PracticeItemInput: z.ZodObject; // el de hoy, sin cambios (practice.ts lo reexporta)
export const MAX_SET_TITLE = 120;
export const PracticeTitleInput: z.ZodString; // z.string().trim().min(1, "Ponle un título a la tanda").max(120, "El título es demasiado largo (máx. 120 letras)")
export const MAX_GUIDE_SOURCE = 300;
export const GuideSourceInput: z.ZodString; // z.string().trim().max(300, "La fuente es demasiado larga (máx. 300 letras)")
export const GUIDE_SOURCE_REQUIRED = "Indica la fuente: el archivo y la página donde la profesora explica el método";
/** Primer error de los ejercicios de una tanda, o null. Mensajes de hoy: «La tanda no tiene ejercicios» y «El ejercicio N es de test: necesita opciones y el índice de la correcta». */
export function checkItems(mode: PracticeMode, items: PracticeItemInput[]): string | null;
export type ItemFields = { position: number; question: string; options: string[] | null; correct_option: number | null; answer: string | null; hint: string | null; solution: string };
export function itemFields(mode: PracticeMode, item: PracticeItemInput, position: number): ItemFields;

// src/features/estudios/practice-edit.ts (nuevo, puro)
export const PracticeEditItemInput: z.ZodObject; // PracticeItemInput.extend({ id: z.string().uuid().optional() })
export const PracticeEditInput: z.ZodObject; // z.object({ titulo: PracticeTitleInput.optional(), ejercicios: z.array(PracticeEditItemInput).min(1).max(15).optional() })
export type PracticeEditInput = z.infer<typeof PracticeEditInput>;
export type ExistingItem = Pick<PracticeItem, "id" | "question" | "options" | "correct_option" | "chosen_option" | "correct">;
export type PracticeEditPlan = {
  updates: Array<{ id: string; fields: ItemFields & { chosen_option?: null; correct?: boolean | null; answered_at?: null } }>;
  inserts: ItemFields[];
  deletes: string[];
  resets: string[]; // ids cuya respuesta se borra (también están en updates)
  answers: Array<boolean | null>; // `correct` de cada ejercicio tras editar, en el orden nuevo
};
export function planPracticeEdit(mode: PracticeMode, existing: ExistingItem[], incoming: Array<z.infer<typeof PracticeEditItemInput>>): PracticeEditPlan | { error: string };
export type EditOutcome = { kind: "abierta" } | { kind: "terminada"; correct: number; total: number } | { kind: "reabierta" };
export function editOutcome(answers: Array<boolean | null>, wasFinished: boolean): EditOutcome;
// Errores de ids: «El ejercicio N lleva un id que no es de esta tanda», «El ejercicio N repite el id de otro ejercicio» (N desde 1).

// src/features/estudios/logic.ts (puro)
/** Título de una tanda: el suyo (recortado) o «Tanda N». */
export function practiceSetTitle(set: Pick<PracticeSet, "title">, number: number): string;
export type GuideMethodInfo = { label: string; tone: Tone; note: string | null; source: string | null };
/**
 * profesora → { label: "Método de la profesora", note: null, source: "Fuente: <fuente>" | null }
 * claude    → { label: "Método Claude", note: "No es el método de la profesora: es una forma de resolverlo que propone Claude.", source: "<fuente>" | null } (DP-P8)
 * null o desconocido → null
 */
export function guideMethodInfo(method: string | null, source: string | null): GuideMethodInfo | null;

// src/features/estudios/practice.ts (server-only)
export function insertPractice(supabase: Db, typeId: string, mode: PracticeMode, items: PracticeItemInput[], title: string): Promise<string>;
export type PracticeSetView = { set: PracticeSet; items: PracticeItem[]; type: ExerciseType; topic: { id: string; title: string; subjectId: string; subjectName: string }; number: number };
export function viewPractice(supabase: Db, setId: string): Promise<PracticeSetView | null>;
export type EditedPractice = { id: string; title: string; typeId: string; pending: number; outcome: EditOutcome["kind"] };
export function editPractice(supabase: Db, setId: string, input: PracticeEditInput): Promise<EditedPractice>; // lanza Error con el mensaje
// practiceHistory: cada tanda gana { id: string; titulo: string } (titulo = practiceSetTitle(s, i + 1)).

// src/features/estudios/actions.ts
export function saveGuide(typeId: string, guide: string, method: string, source?: string | null): Promise<ActionResult>;
export function createPractice(typeId: string, mode: PracticeMode, items: PracticeItemInput[], title: string): Promise<{ error?: string } | { id: string }>;
export function updatePractice(setId: string, input: PracticeEditInput): Promise<{ error?: string } | { set: EditedPractice }>;

// src/features/estudios/queries.ts
// getPracticeView(id) devuelve además: number: number

// src/features/estudios/ask.ts
export type AskKind = "types" | "guide" | "practice" | "plan" | "subject" | "summary" | "edit_practice";
export type AskContext = { /* lo de hoy */ setId?: string; setTitle?: string };
// ASK_FIELDS.edit_practice: [cambio (default "texto"), figuras (default "si")]
export function needsExtra(kind: AskKind, values?: AskValues): boolean; // subject siempre; edit_practice con cambio "texto"
// SAVED_KINDS sigue siendo ["types", "guide", "practice", "summary"].
```

- **MCP: entradas.**
  - `guardar_guia`: `{ exercise_type_id: uuid, guia: string (min 1), metodo: "profesora" | "claude", fuente?: string (recortada, máx. 300) }`.
  - `crear_practica`: `{ exercise_type_id, modalidad, ejercicios, titulo: string (recortado, 1–120) }`.
  - `ver_practica`: `{ practice_set_id: uuid }`.
  - `editar_practica`: `{ practice_set_id: uuid, titulo?: string (1–120), ejercicios?: Array<PracticeItemInput & { id?: uuid }> (1–15) }`. No tiene la clave `modalidad`, y zod quita las claves desconocidas.
- **MCP: salidas.** Los errores se devuelven como `{ error: string }`, sin lanzar.
  - `guardar_guia`: `{ mensaje: "Guía guardada y avisado al móvil." }`.
    - Con `profesora` y sin fuente (o solo espacios): `{ error: GUIDE_SOURCE_REQUIRED }`, sin guardar ni avisar.
  - `crear_practica`: `{ id, mensaje }`, como hoy. El aviso:
    - `kind: "claude"`;
    - título «Claude te ha preparado la tanda «<titulo>»»;
    - cuerpo «<N ejercicios> de test|desarrollo, con pista y solución.»;
    - url `/estudios/practica/<id>`.
  - `resultados_practica`: lo de hoy, más `metodo_guia: "profesora" | "claude" | null` y `fuente_guia: string | null`. Cada `tandas[i]` lleva además `id` y `titulo`.
  - `ver_practica`:
    ```ts
    {
      id, titulo, modalidad, tipo, exercise_type_id, tema, asignatura,
      terminada: boolean, aciertos: number, total: number, sin_responder: number,
      ejercicios: Array<{
        id, enunciado, pista: string | null, solucion: string, respondido: boolean, acerto: boolean | null,
        // en test:
        opciones: string[], correcta: number, marcada: number | null,
        // en desarrollo:
        resultado: string | null,
      }>,
    }
    ```
    - `titulo` es `practiceSetTitle(set, number)` y `aciertos` cuenta los `correct === true`.
    - Si la tanda es ajena o no existe: `{ error: "Tanda no encontrada" }`.
  - `editar_practica`: `{ mensaje: "Tanda cambiada y avisado al móvil.", terminada: boolean, reabierta: boolean, sin_responder: number }`. El aviso:
    - `kind: "claude"`;
    - título «Claude ha cambiado la tanda «<título>»», con el título ya editado o «Tanda N»;
    - cuerpo «Sin responder: <N ejercicios>.» si `pending > 0`, y «No queda nada sin responder.» si no;
    - url `/estudios/practica/<id>`.
- **UI** (textos, para la comprobación a mano):
  - chips «Método de la profesora» y «Método Claude»;
  - línea «Fuente: …»;
  - en cada tanda de la lista, el título y debajo «Test · 5 dic»;
  - la cabecera de la tanda: título «<título>» y encima «Test · <tipo>»;
  - el botón «Pedir cambios a Claude» abre el `dialog` «Pedir a Claude», con los campos «Qué quieres cambiar» y «Figuras».

## Orden de ejecución
```
Paso de tests → T1 → (T2 ∥ T3 ∥ T5a) → T4 → T5b → T6
```
- **T2, T3 y T5a, en paralelo:** no comparten archivos.
  - T2 solo toca `ask.ts`.
  - T3 toca `saveGuide` en `actions.ts`, tres herramientas de `tools.ts`, `guideMethodInfo` en `logic.ts`, `method-badge.tsx` y `guidePanel`.
  - T5a solo toca `practice-edit.ts`, que es nuevo.
  - T2 y T5a también pueden ir en paralelo con T4.
- **T4 va después de T3.** La spec las daba como independientes, pero comparten `actions.ts`, `tools.ts` (los dos tocan `resultados_practica`: T3 el método y T4, por `practiceHistory`, los títulos), `logic.ts` y `ejercicio/[id]/page.tsx`.
- **T5b va después de T4, T5a y T2:**
  - toca `practice.ts`, `actions.ts`, `tools.ts` y la página de la tanda, igual que T4;
  - usa `viewPractice` y `practiceSetTitle` (T4), `planPracticeEdit` y `editOutcome` (T5a), y `edit_practice` y `needsExtra` (T2).
- **T6** lo cierra todo.
- **Archivos sensibles:**
  - `practice.ts`: T1 (mover el esquema), luego T4 y luego T5b, en serie;
  - `tools.ts`, `actions.ts` y `logic.ts`: T3, luego T4 y luego T5b, en serie;
  - `ejercicio/[id]/page.tsx`: T3 (`guidePanel`) y luego T4 (`setsPanel`);
  - `practica/[id]/page.tsx`: T4 (título) y luego T5b (botón);
  - `ask.ts`: solo T2; `ask-claude.tsx`: solo T5b.

## Plan de tests
Los tests se escriben antes, en el paso de tests, y el implementador no los toca.
- **Archivos nuevos:**
  - `src/features/estudios/practice-edit.test.ts` (unit);
  - `src/features/estudios/practice-input.test.ts` (unit);
  - `tests/integ/practica-claude.test.ts` (integración), con cuatro `describe`: «BD», «método», «títulos» y «editar».
- **Archivos que crecen:**
  - `src/features/estudios/ask.test.ts`;
  - `src/features/estudios/logic.test.ts`;
  - `tests/unit/schemas.test.ts`.
- **Cómo se escriben:**
  - **Integración:** como `resumen-tema.test.ts` y `ask.test.ts`. Usuarios con `createTestUser()` (A y B), `runAsUser(email, …)` e `insertMinimal`, y las herramientas llamadas con `tool.run(tool.input.parse(args))`. `quietOff` en el usuario que recibe avisos, y se mira la fila de `notifications`, no el push. Las tandas se siembran con `insertMinimal` + `update`, o con `crear_practica`. Las respuestas se siembran con `a.db.from("practice_items").update({ chosen_option, correct, answered_at })`.
  - **Unit:** las funciones puras se llaman con datos a mano. Los esquemas MCP se prueban con `find(name).input.safeParse`, como en `schemas.test.ts`.
- **Sin e2e nuevos** (DP-P10).

| CA | Test | Nivel | Archivo previsto |
|----|------|-------|------------------|
| CA-1 | `buildPrompt("types", ctx)` contiene la frase literal de tipos de la §5 y va antes de «Después guárdalos con guardar_tipos_ejercicio.». Con `{ ejercicios: "1 a 3" }`, también la contiene. Sin «undefined» | unit | `src/features/estudios/ask.test.ts` |
| CA-2 | `buildPrompt("guide", ctx)` contiene la frase literal de guía de la §5, que cita `metodo «profesora»`, `fuente` y `metodo «claude»`. Va después de «Lee la teoría y el boletín con leer_archivo.» y antes de «Guárdalo con guardar_guia.» | unit | `src/features/estudios/ask.test.ts` |
| CA-3 | `buildPrompt("practice", ctx)` contiene la frase literal de tanda de la §5 (con «titulo»), justo antes de «Guárdala con crear_practica.». El test que ya existe «lleva lo elegido y el texto libre» sigue en verde | unit | `src/features/estudios/ask.test.ts` |
| CA-4 | **Unit:** el esquema de `guardar_guia` rechaza sin `metodo`, con `metodo: "otro"` y con `fuente` de 301 letras. Acepta `{ metodo: "claude" }` sin fuente y `{ metodo: "profesora", fuente: "Tema 3.pdf, pág. 12" }`. **Integ:** con `profesora` sin fuente y con `fuente: "   "`, devuelve `{ error: GUIDE_SOURCE_REQUIRED }`, y `guide`, `guide_method` y `guide_source` siguen como estaban, sin avisos nuevos (cuenta de `notifications` antes y después). Con `claude` sin fuente: `guide_method = "claude"`, `guide_source = null` y un aviso | unit + integ | `tests/unit/schemas.test.ts`; `tests/integ/practica-claude.test.ts` («método») |
| CA-5 | **Integ:** `guardar_guia` con `profesora` + fuente F → `guide_method = "profesora"`, `guide_source = F` y `guide_at` no nulo. Luego, `claude` sin fuente → `"claude"` y `null`. **BD:** con `a.db`, `update` de `exercise_types` con `guide_method: "otra"` o `guide_source` de 301 letras da `code: "23514"`. Las filas sin método siguen leyéndose | integ | `tests/integ/practica-claude.test.ts` («método», «BD») |
| CA-6 | `guideMethodInfo("profesora", "Tema 3.pdf, pág. 12")` → `label` «Método de la profesora», `note` null y `source` «Fuente: Tema 3.pdf, pág. 12». `guideMethodInfo("claude", null)` → «Método Claude», con `note` la frase literal de la §2.1 y `source` null. `guideMethodInfo("claude", "la teoría no explica este tipo")` → `source` igual al texto. `guideMethodInfo(null, "x")` → `null`. En pantalla, se comprueba a mano (DP-P10) | unit | `src/features/estudios/logic.test.ts` |
| CA-7 | `resultados_practica` de un tipo con guía `profesora` + F devuelve `metodo_guia: "profesora"` y `fuente_guia: F`. De un tipo sin guía: `null` y `null` | integ | `tests/integ/practica-claude.test.ts` («método») |
| CA-8 | **Unit:** el esquema de `crear_practica` rechaza sin `titulo`, con `""`, con `"   "` y con 121 letras. Acepta 120. `parse` de `"  Kruskal 1  "` da `"Kruskal 1"`. `PracticeTitleInput` da los mensajes del contrato. **Integ:** `crear_practica` con `titulo` → `practice_sets.title` guardado y recortado. **BD:** `insert` de `practice_sets` con `title: ""` o con 121 letras da `23514`, y con `title` null se inserta (antiguas) | unit + integ | `tests/unit/schemas.test.ts`; `src/features/estudios/practice-input.test.ts`; `tests/integ/practica-claude.test.ts` («títulos», «BD») |
| CA-9 | `practiceSetTitle({ title: "Test de Kruskal 1" }, 3)` es «Test de Kruskal 1». Con `title: null` es «Tanda 3», y con `"  "` también. **Integ:** tres tandas sin título del mismo tipo: `getPracticeView(segunda).number` es 2. En pantalla (lista y cabecera), se comprueba a mano (DP-P10) | unit + integ | `src/features/estudios/logic.test.ts`; `tests/integ/practica-claude.test.ts` («títulos») |
| CA-10 | `crear_practica` con `titulo: "Test de Kruskal 1"` deja un aviso `claude` con el título «Claude te ha preparado la tanda «Test de Kruskal 1»» y la url `/estudios/practica/<id>`. `resultados_practica` del tipo, con una tanda antigua sin título y la nueva, da `tandas[0].titulo` «Tanda 1», `tandas[1].titulo` «Test de Kruskal 1» y los `id` de cada una | integ | `tests/integ/practica-claude.test.ts` («títulos») |
| CA-11 | **Unit:** `ver_practica` rechaza `practice_set_id: "123"`. **Integ:** en una tanda de test de A, con un ejercicio respondido bien, otro mal y otro sin responder, `ver_practica` devuelve `titulo`, `modalidad`, `tipo`, `tema`, `terminada` y `aciertos: 1`. Devuelve también cada ejercicio con su `id` (los de la base, en orden), `opciones`, `correcta`, `marcada` y `acerto` (`true`, `false` y `null`). Como B, y con `randomUUID()`: `{ error: "Tanda no encontrada" }` | unit + integ | `tests/unit/schemas.test.ts`; `tests/integ/practica-claude.test.ts` («editar») |
| CA-12 | **Unit** (`planPracticeEdit`), una prueba por fila de la tabla de la §2.3: (1) mismo enunciado y opciones con otra pista → en `updates`, sin campos de respuesta; (2) solo cambia la correcta, con lo marcado igual a la nueva → `correct: true`, y con otro → `false`; si estaba sin responder, sin campos de respuesta; (3) otro enunciado u otras opciones → en `resets`, con los tres campos a `null`; (4) sin `id` → en `inserts`; (5) uno que falta → en `deletes`; (6) un `id` ajeno o repetido → `{ error }` con los mensajes del contrato. Además, `position` sigue el orden nuevo y `answers` cuadra con el resultado. **Integ** (`editar_practica`): una tanda de A con 4 ejercicios respondidos. Se manda [1 con otra pista, 2 con solo otra correcta, 3 con otro enunciado, uno nuevo], sin el 4. En la base: el 1 conserva `chosen_option`, `correct` y `answered_at`; el 2 tiene `correct` recalculado; el 3 queda sin responder; hay uno nuevo sin responder; el 4 ya no está; las `position` son 0 a 3. Con un id repetido, o con el id de un ejercicio de **otra tanda de A** o de B: `{ error }`, y la tanda queda **idéntica** (título, ejercicios y respuestas; se compara el `select` de antes y el de después) | unit + integ | `src/features/estudios/practice-edit.test.ts`; `tests/integ/practica-claude.test.ts` («editar») |
| CA-13 | **Unit:** `Object.keys(find("editar_practica").input.shape)` es `["practice_set_id", "titulo", "ejercicios"]` (sin `modalidad`). `planPracticeEdit("test", …)` con un ejercicio sin `opciones` o con `correcta` fuera de rango → `{ error: "El ejercicio N es de test: …" }`. En desarrollo, las `opciones` que lleguen quedan en `null`. **Integ:** editar una tanda de test con un ejercicio sin opciones → `{ error }`, la tanda queda idéntica y `mode` sigue igual | unit + integ | `tests/unit/schemas.test.ts`; `src/features/estudios/practice-edit.test.ts`; `tests/integ/practica-claude.test.ts` («editar») |
| CA-14 | **Unit** (`editOutcome`): `([true, false], false)` → `abierta`; `([true, true, true, true, false], true)` → `terminada` 4/5; `([true, null], true)` → `reabierta`. **Integ:** (a) tanda terminada (la única del tipo, con 3/5 y el tipo «practicando»). Se edita cambiando solo la correcta de dos ejercicios, para que queden 5/5 → `correct: 5`, `total: 5`, `finished_at` igual que antes y el tipo «dominado». (b) Otra tanda terminada (la última del tipo, tipo «dominado»). Se añade un ejercicio nuevo → `finished_at`, `correct` y `total` en `null`, el tipo sigue «dominado» y `ver_practica` dice `terminada: false`. Si se elige la DP-P7 (a), un caso más: editar una tanda terminada que **no** es la última no cambia el estado del tipo | unit + integ | `src/features/estudios/practice-edit.test.ts`; `tests/integ/practica-claude.test.ts` («editar») |
| CA-15 | **Integ:** en una tanda terminada con respuestas, `editar_practica` con solo `{ titulo: "Nuevo" }` cambia `title`. Los ejercicios (con sus respuestas), `finished_at`, `correct`, `total` y el estado del tipo quedan idénticos. B edita la tanda de A → `{ error: "Tanda no encontrada" }`, A no cambia y no hay avisos nuevos. `{ practice_set_id }` sin nada más → `{ error: "No hay nada que cambiar: manda titulo o ejercicios" }` (DP-P11) | integ | `tests/integ/practica-claude.test.ts` («editar») |
| CA-16 | Tras el caso (b) de CA-14, hay un aviso `claude` con el título «Claude ha cambiado la tanda «<título>»», el cuerpo «Sin responder: 1 ejercicio.» y la url `/estudios/practica/<id>`. Tras el caso (a), el cuerpo es «No queda nada sin responder.» | integ | `tests/integ/practica-claude.test.ts` («editar») |
| CA-17 | Con `ctx` + `setId: "S"` y `setTitle: "Test de Kruskal 1"`, `buildPrompt("edit_practice", ctx)` es exactamente el mensaje de la §2.4 con la frase de `texto` y `FIGURES`. Cada valor de `cambio` pone su frase literal de la §5. Con `figuras: "no"`, no sale `ver_pagina`. El texto libre va como «Además: el 3 está mal enunciado». `ASK_FIELDS.edit_practice` tiene las etiquetas «Qué quieres cambiar» y «Figuras», con las cinco opciones en orden. `isSavedKind("edit_practice")` es `false`, `SAVED_KINDS` no cambia y `SaveRequestInput` rechaza `kind: "edit_practice"`. `needsExtra("edit_practice", {})` es `true`, con `{ cambio: "facil" }` es `false`, y con `subject` es `true`. El botón en la pantalla se comprueba a mano (DP-P10) | unit | `src/features/estudios/ask.test.ts` |
| CA-18 | El test `schemas.test.ts:39-62` suma el kind `"edit_practice"` a la lista de mensajes (con `setId` y `setTitle` en `ctx`). La lista exacta (`toEqual`) pasa a ser: `crear_plan_estudio`, `crear_practica`, `editar_practica`, `guardar_figura_dibujo`, `guardar_figura_recorte`, `guardar_guia`, `guardar_resumen_tema`, `guardar_tipos_ejercicio`, `leer_archivo`, `resultados_practica`, `tiempo_estudio`, `ver_calendario`, `ver_pagina`, `ver_practica` y `ver_resumen_tema`. Todas existen en `MCP_TOOLS` | unit | `tests/unit/schemas.test.ts` |

Tests que ya existen y cambian en el paso de tests:
- **`tests/unit/schemas.test.ts:39-62`:** la lista exacta crece con `editar_practica` y `ver_practica`, y el kind `edit_practice`. Es un cambio querido de un test de las specs 002 y 011.
- **`tests/integ/ask.test.ts:57`:** llama a `guardar_guia` con `{ exercise_type_id, guia }`. Con `metodo` obligatorio, `tool.input.parse` lanzaría, así que pasa a `{ exercise_type_id, guia: "## Pasos", metodo: "claude" }`. Es un cambio querido; el resto del test no cambia.
- **`src/features/estudios/ask.test.ts` «mensajes (CA-1)»:** solo comprueba fragmentos que siguen en los mensajes. No cambia.
- **Sin cambios, pero tienen que seguir en verde:**
  - `tests/e2e/flujos/estudios-directo.spec.ts` y `figuras.spec.ts`: siembran tandas sin título y no miran el `h1` de la tanda, así que no les afecta que pase a «Tanda N»;
  - `tests/integ/dominio.test.ts`: siembra tandas con `insert` directo y `title` es opcional;
  - `tests/integ/mcp.test.ts`: compara con `MCP_TOOLS`, así que se adapta solo.

## Migraciones de BD
- Una sola: `supabase/migrations/20261208000000_metodo_guia_titulos_tandas.sql` (T1), posterior a `20261207000000_resumen_tema.sql`. Va antes de cualquier código que lea o escriba `title`, `guide_method` o `guide_source`.
- Orden dentro del archivo: `practice_sets.title` → `exercise_types.guide_method` y `guide_source` → `comment`.
- **Compatible con el código actual:** solo añade columnas que pueden ser nulas, con `check` que el `null` cumple.
- **Reversibilidad:** no hay migraciones de bajada. Deshacerla sería otra migración con `alter table … drop column` de las tres columnas. Se perderían los títulos y los métodos, pero ningún otro dato depende de ellos.
- **Producción:**
  1. El usuario la aplica a mano en el SQL editor de Supabase **antes** de subir a `main`.
  2. La comprueba con la consulta de la §6 de la spec, que debe dar tres filas.
  3. Sube a `main`.
  4. **Reconecta el conector** en claude.ai.

## Decisiones pendientes
Las ha encontrado el planificador al cruzar la spec con el código. No reabren ninguna DP de la spec.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-P1 | ¿Dónde viven `PracticeItemInput`, `checkItems` e `itemFields`? Hoy el esquema está en `practice.ts`, que lleva `server-only`. Si `practice-edit.ts` lo importa de ahí y `practice.ts` importa `checkItems` de `practice-edit.ts`, el import es circular | (a) `practice-input.ts` nuevo y puro, creado en T1, que `practice.ts` reexporta; (b) todo dentro de `practice-edit.ts`; (c) dejarlo en `practice.ts` y que `practice-edit.ts` lo importe | (a): sin ciclo, sin `server-only` en lo puro, sin cambiar los imports de hoy, y deja que T3, T4 y T5a vayan sin tocar el mismo archivo. Es el patrón de `summary-input.ts` y `figure-input.ts` (alta) | Aprobada con la recomendación (2026-12-06) |
| DP-P2 | ¿Se parte la T5 de la spec? | (a) T5a pura (en paralelo desde el principio) y T5b servidor + MCP + botón; (b) una sola T5 | (a): la parte con más reglas se prueba en unit sin esperar a T4, y T5b queda del tamaño de una sesión (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P3 | La spec dice «la frase de figuras de siempre (con `exercise_type_id`)», pero `FIGURES` no menciona `exercise_type_id`: el id ya va en el mensaje | (a) usar `FIGURES` tal cual, como guía y tanda; (b) una variante que diga «con exercise_type_id Y» | (a): es «la de siempre», y el id ya está en la primera frase (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P4 | Con «Lo que escriba abajo» (por defecto) y el texto libre vacío, el mensaje dice «Haz los cambios que te pido abajo.» sin pedir nada | (a) no se abre Claude hasta escribir algo, como en «Lo que quieras» de la asignatura (`needsExtra` y una línea en `ask-claude.tsx`); (b) dejarlo | (a): evita un mensaje vacío con el valor por defecto. Toca `ask-claude.tsx`, que la spec daba por no tocado, pero es una línea (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P5 | Cabecera de la tanda: si el título pasa a ser el de la tanda, el nombre del tipo desaparece | (a) título = el de la tanda y, encima, «Test · <tipo>» (hoy es «Test · <tema>»); (b) título = el de la tanda y encima, «Test · <tema>» | (a): el tipo es lo que más se necesita saber, y el tema está a un toque en «Tipo de ejercicio» (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P6 | En las salidas del MCP (`resultados_practica`, `ver_practica`), ¿qué `titulo` llevan las tandas antiguas? | (a) «Tanda N», como en pantalla; (b) `null` | (a): Claude y el usuario las nombran igual. `editar_practica` sin `titulo` no guarda «Tanda N»: el `null` se queda (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P7 | Si se edita una tanda terminada que **no es la última** terminada del tipo, aplicar `passed` podría bajar a «practicando» un tipo que otra tanda más nueva dejó «dominado» | (a) recalcular el estado del tipo solo si es la última terminada del tipo; (b) siempre, como dice la §2.3 | (a): con (b), corregir los errores de una tanda vieja quitaría el «dominado». Precisa la §2.3 y el CA-14 sin contradecir la DP-6 (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P8 | Con `claude`, la fuente es en realidad un motivo («la teoría no explica este tipo») | (a) se enseña tal cual, sin «Fuente:»; (b) «Fuente: …» como con `profesora` | (a): «Fuente: la teoría no explica este tipo» se lee mal (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P9 | La frase nueva de tipos manda usar la herramienta `asignatura`, que pide `subject_id`, pero los mensajes de tipos y guía no lo llevan (`AskContext` sin `subjectId` en esas pantallas) | (a) dejarlo: Claude lo saca con `estudios`, como ya hace con los archivos; (b) añadir `subjectId` al contexto y «(subject_id S)» al mensaje | (a): no cambia las frases literales que fija la spec y ya funciona así hoy. (b) ahorra una llamada y se puede hacer después (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P10 | ¿Hacen falta e2e para el chip, el título en la lista y la cabecera, y el botón? | (a) no: funciones puras en unit y una comprobación a mano; (b) ampliar `estudios-directo.spec.ts` | (a): sin Docker no se ejecutan y la verificación es ligera; lo que se pinta sale tal cual de `guideMethodInfo` y `practiceSetTitle` (media) | Aprobada con la recomendación (2026-12-06) |
| DP-P11 | `editar_practica` sin `titulo` ni `ejercicios` | (a) error «No hay nada que cambiar: manda titulo o ejercicios»; (b) no hacer nada y avisar igual | (a): un aviso al móvil sin cambios confunde (alta) | Aprobada con la recomendación (2026-12-06) |

## Riesgos de implementación
- **Una edición falla a medias.** Supabase no tiene transacciones desde el cliente. → `planPracticeEdit` valida todo (ids, modalidad, opciones) antes de escribir. Se escribe en orden: actualizar, insertar, borrar y, por último, la tanda. Reenviar la lista completa la deja bien: lo insertado en el intento fallido no lleva `id` en la lista nueva, así que se borra.
- **`tools.ts`, `actions.ts`, `logic.ts` y `practice.ts` los tocan varias tareas.** → T3, T4 y T5b van en serie, y cada una toca solo las funciones marcadas en «Zona de archivos».
- **Tests escritos antes rompen `tsc` y el unit en la rama** (imports que aún no existen) hasta T5b. → Es lo esperado. CI corre en cada push: no se hace push hasta terminar T5b, o se acepta CI en rojo en la rama mientras tanto.
- **El cambio de contrato de `guardar_guia` rompe un test que ya existe** (`tests/integ/ask.test.ts:57`). → Se cambia en el paso de tests (ver arriba). Busca otros: no hay más llamadas a `guardar_guia` ni a `crear_practica` en `tests/`.
- **`PracticeLive` abierto mientras Claude edita la tanda.** Responder a un ejercicio ya borrado actualiza 0 filas y no da error. → Lo mitigan `RefreshOnReturn` y el aviso, que abre la tanda ya recargada. No se cambia `answerPracticeItem` (fuera de alcance).
- **Comparación exacta de enunciados.** Si Claude reescribe el mismo enunciado con un espacio de más, la respuesta se borra. → Es el comportamiento seguro, porque no da por buena una respuesta a algo distinto. La descripción de `editar_practica` pide copiar tal cual los que no cambian.
- **El número N de «Tanda N»** se calcula con `created_at <=`. Dos tandas creadas en el mismo instante empatarían. → Es improbable, porque se crean de una en una. Si pasa, solo afecta a la etiqueta.
- **`MethodBadge` y el título en la cabecera** se pintan dentro del `…View` con `"use cache: private"` que ya existe, sin lecturas nuevas de cookies ni de la hora. → No cambia nada de Cache Components; se recomienda un `npm run build` al final.
- **Integración sin ejecutar** (sin Docker). → Se escribe copiando la forma de `resumen-tema.test.ts` y `ask.test.ts`. Las reglas más delicadas (`planPracticeEdit` y `editOutcome`) están en unit, que corre en CI. Hay que pasar la integración en local en cuanto haya Docker, antes de dar la spec por cerrada.
- **Producción: migración olvidada o conector sin reconectar.** Un chat abierto fallará al guardar guías y tandas hasta reconectar. → T6 deja el orden de la §6 de la spec en `ESTADO.md` y en `CLAUDE.md`.
