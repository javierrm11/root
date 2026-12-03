# Plan 010 — Temas de cada examen y dominio automático

> Estado: aprobado · Spec: `spec.md` · Rama: `feat/010-examenes-por-temas-y-dominio-auto`

Decisiones que respeta: D-028 (`exams.topic_ids uuid[]`), D-029 (pesos 3/3/2/2, un tipo sin tanda cuenta 0, a mano solo vuelve a automático con el botón o `mastery: null`) y D-030 (migración: a automático los temas con señales; a mano los que no tienen ninguna y tienen dominio mayor que 0). Ninguna tarea contradice una decisión registrada.

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Migración y tipos: `topics.mastery_manual`, `exams.topic_ids` y la función que marca «a mano» los temas viejos | `supabase/migrations/20261206000000_temas_examen_dominio_auto.sql` (nuevo), `src/lib/types.ts` | CA-8 | — | no (va la primera) | `npm run db:reset` + `npm run test:env`; `npx tsc --noEmit`; `npm run lint`; `npm run test:integ -- tests/integ/dominio.test.ts -t "CA-8"` |
| T2 | Lógica pura: `computeMastery`, `effectiveMastery`, `examTopics`, `masteryBreakdownLabel`, `rescheduleOverdue` con `examByTopic`; quitar `suggestedMastery` y su aviso; `rescheduleOverdueTasks` lee temas | `src/features/estudios/logic.ts`, `src/features/estudios/plan.ts`, `src/features/estudios/components/exercise-types.tsx` | CA-1, CA-2, CA-9, CA-14 (y el aviso quitado de CA-6) | T1 | sí, con T5 | `npm run test:unit -- src/features/estudios/logic.test.ts`; `npx tsc --noEmit`; `npm run lint` |
| T3 | Dominio efectivo en las lecturas: `loadMasteries` (nuevo), `loadStudyBase` y `getSubjectDetail` con el efectivo y su desglose, y objetivos | `src/features/estudios/mastery.ts` (nuevo), `src/features/estudios/queries.ts`, `src/features/objetivos/queries.ts` | CA-3, CA-5 | T1, T2 | no (toca `queries.ts`) | `npm run test:integ -- tests/integ/dominio.test.ts`; `npx tsc --noEmit`; `npm run lint` |
| T4 | Temas del examen en las lecturas: `getNextExam`, `getPriorityTopics`, `getExamsView` y los exámenes de `getSubjectDetail` con `examTopics` | `src/features/estudios/queries.ts` | CA-11, CA-12, CA-13, CA-15 | T2, T3 | no (toca `queries.ts` después de T3) | `npm run test:integ -- tests/integ/temas-examen.test.ts -t "CA-1[1-5]"` (CA-10 y CA-14 pueden seguir en rojo hasta T5 y T2); `npx tsc --noEmit`; `npm run lint` |
| T5 | Escrituras: `setMastery` marca «a mano», `resetMastery` nueva, `saveExam` guarda y valida `topic_ids`; `list()` lee valores repetidos | `src/features/estudios/actions.ts`, `src/lib/form.ts` | CA-4, CA-10 | T1 | sí, con T2 | `npm run test:integ -- tests/integ/dominio.test.ts -t "CA-4"` y `-- tests/integ/temas-examen.test.ts -t "CA-10"`; `npm run test:unit`; `npx tsc --noEmit`; `npm run lint` |
| T6 | MCP: `crear_examen` con `temas`, `estudios` y `asignatura` con los campos nuevos, `actualizar_dominio_tema` con `mastery: null` | `src/features/mcp/tools.ts` | CA-7, CA-18 | T3, T4, T5 | sí, con T7 y T8 | `npm run test:integ -- tests/integ/mcp.test.ts`; `npx tsc --noEmit`; `npm run lint` |
| T7 | UI del dominio: `MasteryPicker` con «auto» / «a mano», desglose, «Calculado: N/5» y «Volver a automático» | `src/features/estudios/components/topic-item.tsx` | CA-6 | T3, T5 | sí, con T6 y T8 | `npm run test:e2e -- tests/e2e/flujos/dominio.spec.ts tests/e2e/flujos/estudios.spec.ts tests/e2e/flujos/objetivos.spec.ts`; `npx tsc --noEmit`; `npm run lint` |
| T8 | UI de los exámenes: `ExamTopicsPicker` (nuevo, cliente), `ExamFields`, `ExamRow` con los temas, y las dos páginas pasan los temas | `src/features/estudios/components/exam-topics-picker.tsx` (nuevo), `src/features/estudios/components/fields.tsx`, `src/features/estudios/components/exams.tsx`, `src/app/(app)/estudios/(tabs)/examenes/page.tsx`, `src/app/(app)/estudios/asignatura/[id]/page.tsx` | CA-16, CA-17 | T4, T5 | sí, con T6 y T7 | `npm run test:e2e -- tests/e2e/flujos/temas-examen.spec.ts tests/e2e/flujos/estudios.spec.ts` (el e2e hace el build, que valida Cache Components); `npx tsc --noEmit`; `npm run lint` |

Al final, con todo integrado: `npm run lint`, `npx tsc --noEmit`, `npm test` y `npm run test:e2e` (verificación ligera: solo lint y tests, sin capturas).

### Detalle de cada tarea

**T1 — Migración y tipos**
- Objetivo: el esquema nuevo, y los temas que ya existen quedan según D-030.
- Migración `20261206000000_temas_examen_dominio_auto.sql`:
  - `alter table public.topics add column mastery_manual boolean not null default false;`
  - `alter table public.exams add column topic_ids uuid[] not null default '{}';`
  - Función `private.backfill_mastery_manual(p_topic_ids uuid[] default null)` (ver DP-P4): pone `mastery_manual = true` en los temas con `mastery > 0` que no tienen tipos de ejercicio, ni contenidos, ni boletines (`study_files.kind = 'boletin'`). Con `p_topic_ids` nulo recorre todos; con una lista, solo esos (para el test). El resto queda en automático (el valor por defecto).
  - `select private.backfill_mastery_manual();` al final.
  - Sin FK en `topic_ids` (D-028). No hay tabla nueva: no se toca `tests/support/tables.ts` ni `rls.test.ts`. No hay enum nuevo: no se toca `catalogos.test.ts`.
- `src/lib/types.ts`: `Topic.mastery_manual: boolean` y `Exam.topic_ids: string[]`.
- No edita ninguna migración aplicada.

**T2 — Lógica pura** (contratos en «Contratos para los tests»)
- `logic.ts`:
  - `MASTERY_WEIGHTS = { types: 3, sets: 3, contents: 2, files: 2 }`.
  - `computeMastery(signals)` → `{ value, breakdown }`. Las señales que no existen no entran en el denominador. Sin ninguna, 0. Una tanda terminada con `total` 0 vale 0.
  - `effectiveMastery(topic, computed)`: `topic.mastery_manual ? topic.mastery : computed`.
  - `examTopics(exam, topics)` → `{ topics, all }`: los marcados que existen y son de la asignatura del examen (filtra por `subject_id` dentro); si no queda ninguno, todos los de la asignatura y `all: true`.
  - `masteryBreakdownLabel(breakdown)`: «2/4 tipos · tandas 65 % · 3/5 contenidos · 1/2 boletines», solo con las señales que existen (DP-P7).
  - `rescheduleOverdue(overdue, load, examBySubject, today, examByTopic = new Map())`: las tareas pasan a tener `topic_id?: string | null`. Si la tarea tiene tema y está en `examByTopic`, usa esa fecha; si no, la regla de hoy. El parámetro nuevo va el último y es opcional, para que los tests actuales de `rescheduleOverdue` sigan valiendo.
  - Se borra `suggestedMastery`.
- `plan.ts` › `rescheduleOverdueTasks`: lee también `topic_id` de las tareas atrasadas, `topic_ids` y `subject_id` de los exámenes próximos y `id, subject_id` de los temas; con `examTopics` monta `examByTopic` (para cada tema, la fecha del examen más cercano que lo incluye).
- `exercise-types.tsx`: se quita el bloque «… tipos dominados · dominio sugerido N/5 · Aplicar» y los imports de `setMastery`, `MAX_MASTERY` y `suggestedMastery`.

**T3 — Dominio efectivo en las lecturas**
- `mastery.ts` (nuevo, `import "server-only"`): `loadMasteries(supabase, topics)` → `Map<topicId, { value, auto, computed, breakdown }>`. Cuatro consultas en paralelo, solo con las columnas necesarias: `exercise_types` (`id, topic_id, status`), `practice_sets` terminadas de esos tipos (`exercise_type_id, correct, total, finished_at`, ordenadas por `finished_at` desc; se queda la primera de cada tipo), `topic_contents` (`topic_id, done`) y `study_files` con `kind = 'boletin'` (`topic_id, status`). Con `topics` vacío no consulta nada.
- `queries.ts`:
  - `loadStudyBase`: tras leer los temas llama a `loadMasteries` y sustituye `mastery` por el efectivo; añade `masteryAuto`, `masteryComputed` y `masteryBreakdown`. Así `getSubjectsOverview`, `getNextExam`, `getPriorityTopics` y `getExamsView` leen ya el efectivo sin más cambios.
  - `getSubjectDetail`: lo mismo para sus temas (`TopicDetail` gana los tres campos), y `pct` sale del efectivo.
- `objetivos/queries.ts`: `subject_mastery` lee `id, mastery, mastery_manual` de los temas de la asignatura y usa `loadMasteries` (deja de leer `topics.mastery` a pelo).
- Revisión obligatoria: buscar `mastery` en `src/` y confirmar que no queda ninguna lectura directa de la columna fuera de `mastery.ts` y `actions.ts`.

**T4 — Temas del examen en las lecturas**
- `loadStudyBase`: los exámenes llevan `topicIds` resueltos (`examTopics`), `topics: { id, title }[]` y `allTopics`.
- `getNextExam`: `pct` con los temas del examen.
- `getPriorityTopics`: cada tema usa el examen próximo más cercano que lo incluye; un tema que no está en ningún examen próximo no sale. Sigue quitando los de dominio 5.
- `getExamsView`: `upcoming[].masteries` con los temas del examen; cada examen lleva `topics` y `allTopics`; devuelve además `topicOptions: { id, subject_id, title }[]` (todos los temas del usuario, en orden) para el selector.
- `getSubjectDetail`: cada examen (también los pasados) lleva `topics` y `allTopics` resueltos contra los temas de la asignatura.

**T5 — Escrituras**
- `setMastery(topicId, mastery)`: además pone `mastery_manual = true`.
- `resetMastery(topicId)` (nueva): `mastery_manual = false`; no toca `mastery`.
- `saveExam`: lee `topic_ids` con `list()`, quita duplicados y comprueba con una consulta que todos son temas de `subject_id`. Si alguno no lo es, `invalid("El tema … no es de esta asignatura")` (DP-P3) y no guarda nada. Sin temas, guarda `{}`.
- `lib/form.ts` › `list()`: lee todos los valores de la clave (`fd.getAll`) y parte cada uno por comas. Así sirve para las casillas del formulario (valores repetidos) y para el MCP (que manda «a,b» en un solo valor). Es compatible con los usos actuales (DP-P2).

**T6 — MCP**
- `crear_examen`: nuevo `temas: z.array(id).optional()` (DP-P1), que pasa a la acción como `topic_ids`. La descripción explica que sin `temas` entran todos.
- `estudios`: cada examen añade `temas: [{ id, titulo }]` y `todos_los_temas`.
- `asignatura`: cada tema añade `dominio` (efectivo), `dominio_calculado` y `dominio_automatico`; cada examen, `temas` y `todos_los_temas`.
- `actualizar_dominio_tema`: `mastery: z.number().int().min(0).max(5).nullable()`; con `null` llama a `resetMastery`. Descripción actualizada.

**T7 — UI del dominio** (`topic-item.tsx`)
- `MasteryPicker` recibe `value`, `auto`, `computed` y `breakdown`.
- Resumen: «Dominio N/5 · auto» o «Dominio N/5 · a mano». «Dominio N/5» va seguido en el mismo nodo de texto (los e2e actuales buscan «Dominio 0/5»).
- Al abrir: en automático, la línea del desglose (`masteryBreakdownLabel`); a mano, «Calculado: N/5» y el botón «Volver a automático» (`ActionButton` con `resetMastery`).
- Los 5 puntos mantienen `label="Dominio N"` y el grupo `aria-label="Dominio N de 5"`. Al tocar, DP-P5.

**T8 — UI de los exámenes**
- `exam-topics-picker.tsx` (nuevo, `"use client"`): sin asignatura fija, pinta el `Select` de asignatura (controlado) y debajo las pastillas «Temas que entran» (`ChoicePills` con `multiple`, `name="topic_ids"`) de la asignatura elegida, con `key` = asignatura para que al cambiarla se pierdan las marcas. Con asignatura fija, solo las pastillas. Texto «Sin marcar ninguno, entran todos»; sin temas, «Esta asignatura aún no tiene temas: entrarán todos los que añadas».
- `fields.tsx` › `ExamFields`: recibe `topics: { id, subject_id, title }[]` y usa el selector; al editar, marca los `topic_ids` del examen que sigan existiendo.
- `exams.tsx`: `ExamRow` enseña «Temas: A, B» o «Todos los temas» (DP-P6) en las dos variantes (en la compacta, en una segunda línea del `summary`); `ExamRow` y `AddExamSheet` reciben `topics` y lo pasan a `ExamFields`.
- Páginas: Exámenes pasa `topicOptions` de `getExamsView`; la asignatura pasa sus temas (`{ id, subject_id, title }`).
- Siguen el patrón de Cache Components (los datos ya vienen del `…View` cacheado; no hay lecturas nuevas fuera de `<Suspense>`).

### Contratos para los tests
Los tests se escriben antes que el código, así que estos nombres y formas quedan fijados por el plan (en `src/features/estudios/logic.ts` salvo que se diga otra cosa):

```ts
export const MASTERY_WEIGHTS = { types: 3, sets: 3, contents: 2, files: 2 } as const;

export type MasterySignals = {
  /** Tipos de ejercicio del tema, con su última tanda terminada (o null). */
  types: Array<{ status: ExerciseStatus; lastSet: { correct: number; total: number } | null }>;
  contents: { done: number; total: number };
  /** Estado de cada boletín del tema. */
  files: FileStatus[];
};

export type MasteryBreakdown = {
  types?: { dominated: number; total: number };
  sets?: number; // 0–1, media por tipo
  contents?: { done: number; total: number };
  files?: { done: number; inProgress: number; total: number };
};

export function computeMastery(signals: MasterySignals): { value: number; breakdown: MasteryBreakdown };
export function effectiveMastery(topic: { mastery: number; mastery_manual: boolean }, computed: number): number;
export function examTopics<T extends { id: string; subject_id: string }>(
  exam: { subject_id: string; topic_ids: string[] },
  topics: T[],
): { topics: T[]; all: boolean };
export function masteryBreakdownLabel(breakdown: MasteryBreakdown): string;
export function rescheduleOverdue(
  overdue: Array<{ id: string; subject_id: string | null; topic_id?: string | null }>,
  load: Map<string, number>,
  examBySubject: Map<string, string>,
  today: string,
  examByTopic?: Map<string, string>,
): Array<{ id: string; day: string }>;
```

- `breakdown` solo lleva las claves de las señales que existen.
- `actions.ts`: `setMastery(topicId: string, mastery: number)` (como hoy) y `resetMastery(topicId: string)`; `saveExam(id, fd)` lee `topic_ids`.
- Lecturas: los temas de `getSubjectDetail` llevan `mastery` (efectivo), `masteryAuto`, `masteryComputed` y `masteryBreakdown`; sus exámenes y los de `getExamsView().upcoming`, `topics: { id, title }[]` y `allTopics: boolean`; `getExamsView()` devuelve también `topicOptions`.
- SQL: `private.backfill_mastery_manual(p_topic_ids uuid[] default null) returns void`.
- MCP: `crear_examen.temas`, `actualizar_dominio_tema.mastery` nulo, y en la salida `dominio`, `dominio_calculado`, `dominio_automatico`, `temas` y `todos_los_temas`.

## Orden de ejecución
```
T1 → (T2 ∥ T5) → T3 → T4 → (T6 ∥ T7 ∥ T8)
```
- T2 y T5 no comparten archivos (T2: `logic.ts`, `plan.ts`, `exercise-types.tsx`; T5: `actions.ts`, `form.ts`).
- T3 y T4 van en serie porque las dos tocan `queries.ts`.
- T6, T7 y T8 no comparten archivos (T6: `tools.ts`; T7: `topic-item.tsx`; T8: `exam-topics-picker.tsx`, `fields.tsx`, `exams.tsx` y las dos páginas). T7 necesita T5 (`resetMastery`) y T3 (campos del tema); T8 necesita T4 (temas en las lecturas) y T5 (`saveExam`).
- `logic.ts` solo lo toca T2; `actions.ts` solo T5; `tools.ts` solo T6.

## Plan de tests
Los tests se escriben antes (paso de tests) y el implementador no los toca. Archivos nuevos: `tests/integ/dominio.test.ts`, `tests/integ/temas-examen.test.ts`, `tests/e2e/flujos/dominio.spec.ts` y `tests/e2e/flujos/temas-examen.spec.ts`. Integración con `createTestUser()` y `runAsUser`; e2e con usuario desechable y `sembrar()` antes de navegar.

| CA | Test | Nivel | Archivo previsto |
|----|------|-------|------------------|
| CA-1 | `computeMastery`: sin señales → 0; solo contenidos 3/5 → 3; 4 tipos (2 dominados) con últimas tandas 100 %, 90 %, 50 % y ninguna, y boletines `["hecho", "pendiente"]` → 3. Comprueba también el `breakdown` | unit | `src/features/estudios/logic.test.ts` |
| CA-2 | Tema con 2 tipos dominados y última tanda 100 % en los dos, sin contenidos ni boletines → 5 | unit | `src/features/estudios/logic.test.ts` |
| CA-3 | Tema en automático con un tipo, una tanda, un contenido y un boletín: tras `finishPractice` (con las respuestas buenas), tras `setFlag("topic_contents", id, true)` y tras `cycleFileStatus(id, "en_curso")`, `getSubjectDetail` devuelve cada vez el dominio esperado | integ | `tests/integ/dominio.test.ts` |
| CA-4 | `setMastery(tema, 4)` → `mastery_manual` true y dominio 4 aunque luego se marque un contenido; `resetMastery(tema)` → vuelve al calculado | integ | `tests/integ/dominio.test.ts` |
| CA-5 | Tema con `setMastery(…, 5)` y contenidos 1/5 (calculado 1), con un examen próximo y un objetivo `subject_mastery`: `getPriorityTopics` no lo trae, `getSubjectsOverview` da 100 %, `startAdvice` con `getExamsView().upcoming[].masteries` da «Lo tienes dominado: solo repasa» y `getGoals` da 100 | integ | `tests/integ/dominio.test.ts` |
| CA-6 | Sembrar asignatura, tema con 3/5 contenidos hechos y un tipo dominado; abrir el dominio: «Dominio N/5 · auto» y el desglose; tocar un punto: «a mano» y «Calculado: N/5»; «Volver a automático»: «auto». No existe el texto «dominio sugerido» ni el botón «Aplicar» | e2e | `tests/e2e/flujos/dominio.spec.ts` |
| CA-7 | MCP del dueño: `asignatura` trae `dominio`, `dominio_calculado` y `dominio_automatico`; `actualizar_dominio_tema` con 4 y luego con `null` → `dominio_automatico` vuelve a true | integ | `tests/integ/mcp.test.ts` (nuevo `describe`, datos con el `tag` del archivo) |
| CA-8 | Temas preparados (sin señales y dominio 0; sin señales y 3; con contenidos y 1; con un boletín y 4) puestos en `mastery_manual = false` con `withPg`; se llama a `private.backfill_mastery_manual(ids)`; solo el de «sin señales y 3» queda a mano, y el efectivo de cada uno es el esperado | integ | `tests/integ/dominio.test.ts` |
| CA-9 | `examTopics`: marcados que existen → esos; un id borrado o de otra asignatura se ignora; ninguno o ninguno válido → todos, con `all: true` | unit | `src/features/estudios/logic.test.ts` |
| CA-10 | `saveExam` con `topic_ids` = A guarda `{A}`; con un tema de otra asignatura devuelve un error que casa con `/^El tema .+ no es de esta asignatura$/` y no crea el examen. Un caso con dos valores repetidos en el FormData (`append`) guarda los dos | integ | `tests/integ/temas-examen.test.ts` |
| CA-11 | Temas 1–2 a mano con 5 y 3–4 en 0; parcial con 1–2: el consejo con `getExamsView` es «Lo tienes dominado: solo repasa» y `getNextExam().pct` es 100 | integ | `tests/integ/temas-examen.test.ts` |
| CA-12 | Parcial (1–2) a 5 días y final (sin temas) a 30: `getPriorityTopics(10)` da `examDays` 5 a los temas 1–2 y 30 a los 3–4 | integ | `tests/integ/temas-examen.test.ts` |
| CA-13 | Parcial solo con el tema 1 y ningún otro examen próximo: `getPriorityTopics(10)` solo trae el tema 1 | integ | `tests/integ/temas-examen.test.ts` |
| CA-14 | `rescheduleOverdue` con una tarea del tema 3, `examBySubject` con el parcial mañana y `examByTopic` con el final a 20 días; con carga en hoy y mañana, la tarea va a un día después de mañana y antes del final. Apoyo (integ): `rescheduleStudyPlan()` con esos datos reales mueve la tarea más allá del parcial | unit (+ integ de apoyo) | `src/features/estudios/logic.test.ts` y `tests/integ/temas-examen.test.ts` |
| CA-15 | Examen con A y B (y un tema C): `deleteTopic(A)` → el examen tiene `[B]` y `allTopics` false; `deleteTopic(B)` → `[C]` y `allTopics` true (por `getSubjectDetail` y `getExamsView`) | integ | `tests/integ/temas-examen.test.ts` |
| CA-16 | Sembrar asignatura con 3 temas; en la ficha › Exámenes, crear un examen marcando 2: la fila enseña sus títulos; Editar, desmarcar los 2 y guardar: «Todos los temas»; persiste tras `reload()` | e2e | `tests/e2e/flujos/temas-examen.spec.ts` |
| CA-17 | Sembrar dos asignaturas con temas distintos; Exámenes › «Nuevo examen»: elegir la primera y marcar un tema, cambiar a la segunda (salen sus temas, ninguno marcado) y volver a la primera (ninguno marcado) | e2e | `tests/e2e/flujos/temas-examen.spec.ts` |
| CA-18 | MCP del dueño: `crear_examen` con `temas` y luego `estudios` y `asignatura` devuelven ese examen con `temas` (id y título) y `todos_los_temas: false`; otro sin `temas`, `todos_los_temas: true` | integ | `tests/integ/mcp.test.ts` |

Tests que ya existen y cambian en el paso de tests:
- `src/features/estudios/logic.test.ts`: se quita el caso de `suggestedMastery` (deja de existir). Los de `rescheduleOverdue` siguen valiendo porque el parámetro nuevo es opcional.
- `tests/e2e/flujos/estudios.spec.ts` (l. 25–30) y `tests/e2e/flujos/objetivos.spec.ts` (l. 28–30): siguen valiendo si «Dominio 0/5» sigue en el resumen y tocar un punto desde automático lo fija a ese valor (DP-P5). Hay que pasarlos en T7.

## Migraciones de BD
- Una sola: `supabase/migrations/20261206000000_temas_examen_dominio_auto.sql` (T1), posterior a `20261205000000_series_personalizadas.sql`. Va antes que cualquier código que lea `mastery_manual` o `topic_ids`.
- Orden dentro del archivo: columnas → función `private.backfill_mastery_manual` → llamada a la función.
- Reversibilidad: no hay migraciones de bajada. Deshacerla sería otra migración que borre las dos columnas y la función; se perderían las marcas «a mano» y los temas de cada examen (el `mastery` manual sigue en su columna). Las columnas tienen valor por defecto, así que el código viejo seguiría funcionando con ellas puestas.
- Producción: aplicarla antes de desplegar el código (el código nuevo lee las columnas). La función queda en el esquema `private`, que la API no expone.

## Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-P1 | La spec se contradice en el nombre del parámetro nuevo de `crear_examen`: `temas` (2.1, 6 y CA-18) o `topic_ids` (5, «Shared») | (a) `temas`; (b) `topic_ids` como el resto de parámetros de esa herramienta (`subject_id`, `exam_date`) | (a): lo dicen tres sitios de la spec y el CA-18, y casa con los campos de salida (`temas`). Pro de (b): coherencia con los demás parámetros en inglés (alta) | (a) |
| DP-P2 | Cómo lee `saveExam` varios temas. Las casillas mandan la clave repetida y `list()` solo lee el primer valor | (a) cambiar `list()` para que lea todos (`getAll`) y parta cada uno por comas; (b) un helper nuevo (`ids()`) solo para esto | (a): la spec dice «con `list()`», es compatible con sus usos actuales (todos mandan un solo valor) y sirve igual para el MCP. Contra: toca un helper compartido (media) | (a) |
| DP-P3 | Qué pone en «El tema … no es de esta asignatura» | (a) el id; (b) el título (si el tema existe y es del usuario) y si no el id | (a): el error solo puede salir por MCP (el formulario solo enseña temas de la asignatura) y Claude conoce el id. El test usa una expresión regular, así que no bloquea (media) | (a) |
| DP-P4 | Cómo probar el paso de datos de la migración (CA-8), si los tests aplican las migraciones desde cero y no hay datos viejos | (a) el paso va en una función `private.backfill_mastery_manual(ids)` que la migración llama una vez y el test vuelve a llamar sobre temas preparados; (b) el test lee el `update` del archivo de la migración y lo ejecuta; (c) no probarlo | (a): el test ejecuta exactamente el SQL de la migración sin trucos de texto. Contra: deja una función en la base de datos (privada) (media) | (a) |
| DP-P5 | Qué hace tocar un punto en `MasteryPicker`. Hoy, tocar el nivel actual baja uno | (a) en automático, fija exactamente ese valor; a mano, tocar el actual baja uno (como hoy, para poder llegar a 0); (b) siempre como hoy | (a): si el calculado es 3 y tocas el 3, lo normal es querer fijar 3, no 2. Los e2e actuales siguen valiendo (media) | (a) |
| DP-P6 | Cómo se recortan los temas «si son muchos» en la fila del examen | (a) una línea con puntos suspensivos (CSS `truncate`) y el texto completo en `title`; (b) los 3 primeros y «y N más» | (a): no depende del ancho de cada pantalla y es lo que ya se hace en otras filas. Contra: en el móvil se ve poco (media) | (a) |
| DP-P7 | Qué enseña el desglose de boletines si hay alguno en curso | (a) «hechos/total boletines» (el «en curso» solo cuenta en el valor); (b) «1/2 boletines · 1 en curso» | (a): una línea corta, como pide la spec (baja) | (a) |

## Riesgos de implementación
- **Se queda alguna lectura directa de `topics.mastery`** → T3 sustituye el valor en el origen (`loadStudyBase`, `getSubjectDetail`, objetivos) y termina con una búsqueda de `mastery` en `src/`; CA-5 lo comprueba en cuatro sitios.
- **`getSubjectDetail` y `loadStudyBase` hacen 4 consultas más** (y `getSubjectDetail` repite lecturas que ya tiene, como contenidos y tipos) → solo columnas necesarias y en paralelo; las pantallas ya se precargan con `screenCache()`. Si se nota, `loadMasteries` puede aceptar datos ya leídos, sin cambiar su resultado.
- **Las tandas no repintan al terminar** (`refreshRoute: false`) → el dominio nuevo se ve al salir de la tanda (`useRefreshOnLeave`), como dice la spec; CA-3 lo prueba en la lectura, no en la pantalla.
- **`rescheduleOverdue` cambia de firma** → el parámetro nuevo va el último y es opcional; `plan.ts` cambia en la misma tarea (T2) para que `tsc` siga en verde.
- **Quitar `suggestedMastery` rompe `exercise-types.tsx`** → los dos cambios van en T2.
- **`FormData` con valores repetidos**: `tests/support/next.ts` › `form()` usa `set` y no puede mandar dos valores → el test de CA-10 construye ese caso con `append`.
- **Cambiar de asignatura en el formulario de Editar (Exámenes)** con temas marcados de la anterior → el selector usa `key` por asignatura y se pierden las marcas, así que `saveExam` no recibe temas de otra asignatura; y si llegan, la validación lo para.
- **Los e2e de dominio dependen del texto** («Dominio 0/5», «Dominio 3», «Dominio 3 de 5») → T7 los conserva y pasa `estudios.spec.ts` y `objetivos.spec.ts`.
- **La función de la migración, llamada sin lista, recorre todos los temas** del Supabase local → el test la llama siempre con los ids de sus temas.
- **`CLAUDE.md` queda desactualizado** (Estudios: `suggestedMastery` y «el tema sugiere su dominio»; plan de exámenes: regla de reorganizar; base de datos: lista de migraciones) → actualizarlo al cerrar la spec. No es una tarea de código de este plan.
