# Plan 014 — Fórmulas del tema

> Estado: aprobado (2026-12-12) · Spec: `spec.md` (aprobada) · Rama: `feat/014-formulas-tema`

Decisiones que respeta:
- **DP-1 a DP-6 de la spec**, todas decididas. Este plan no las reabre. T4 las registra como **D-039** en `docs/decisiones.md` (tabla `topic_formulas`; Claude solo añade y edita por `id`, no borra; las repetidas se omiten; las peticiones no entran en «Usados antes»).
- D-020 (CI: lint, tipos y unit), D-021 (el kind nuevo **no** entra en `SAVED_KINDS` y el `check` de `claude_requests` no se toca), D-022 (solo Claude), D-029 (las fórmulas no cuentan para el dominio).
- Multiusuario: RLS por `user_id`.

Ninguna tarea contradice una decisión registrada.

**Requiere diseño: no** (§9 de la spec): `FormSheet`, `ActionButton`, `AskClaude`, `Markdown` y las superficies de siempre.

**Verificación ligera** (memoria del proyecto): cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`; al final, `npm run build` (la ficha cambia). La integración y los e2e se escriben pero no se ejecutan sin Docker (*(Docker)*). La pantalla se mira una vez a mano (sobre todo las cinco pestañas en el iPhone).

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Base: migración, tipo, esquema y lógica pura, `DELETABLE`, fila mínima | `supabase/migrations/20261210000000_formulas_tema.sql` (nuevo), `src/lib/types.ts`, `src/features/estudios/formula-input.ts` (nuevo), `src/features/common/actions.ts` (**solo** `DELETABLE`), `tests/support/tables.ts` | CA-3, CA-10 | — | sí, con T2a | tsc, lint, `npm run test:unit -- src/features/estudios/formula-input`; *(Docker)* `db:reset` + `test:integ -- tests/integ/rls.test.ts` |
| T2a | «Pedir a Claude»: kind `formulas`, sus campos y su mensaje | `src/features/estudios/ask.ts` | CA-1, CA-2 | — | sí, con T1 | `npm run test:unit -- src/features/estudios/ask.test.ts` |
| T2b | Servidor y MCP: lectura, `saveFormulas`, `addFormula`, `updateFormula` y las dos herramientas | `src/features/estudios/formulas.ts` (nuevo, `server-only`), `src/features/estudios/actions.ts` (**solo** 3 acciones nuevas), `src/features/estudios/queries.ts` (**solo** `TopicDetail` y `getSubjectDetail`), `src/features/mcp/tools.ts` (**solo** 2 herramientas nuevas) | CA-4 a CA-9 | T1, T2a (por `schemas.test.ts`) | no | todo el unit en verde; *(Docker)* `test:integ -- tests/integ/formulas-tema.test.ts tests/integ/mcp.test.ts` |
| T3 | Pantalla: pestaña, tarjetas, hoja con vista previa, pestañas que caben y `?apartado=formulas` | `src/features/estudios/components/formulas.tsx` (nuevo), `src/features/estudios/components/topic-item.tsx` (**solo** la pestaña y `defaultTab`), `src/components/ui/tabs.tsx` (**solo** `underline`), `src/app/(app)/estudios/asignatura/[id]/page.tsx` (**solo** `apartado`) | CA-11 a CA-13 | T2b | no | tsc, lint, unit, **`npm run build`**, y a mano en el navegador |
| T4 | Docs: `CLAUDE.md`, `docs/decisiones.md` (D-039), `docs/backlog.md` (#17), `ESTADO.md` (con el orden de despliegue) | esos cuatro | — | T3 | no | leerlo; lint |

### Detalle de cada tarea
**T1.** Migración con el SQL de la spec (§6). `TopicFormula` en `types.ts`. `formula-input.ts` es puro (sin `server-only`) y exporta `FormulaInput`, `cleanFormula` y `formulaKey`. `topic_formulas` en `DELETABLE`. Fila mínima: `topic_formulas: async (db) => ({ topic_id: await topic(db), title: "Fórmula", formula: "x" })`.

**T2a.** `AskKind` gana `"formulas"`; `ASK_FIELDS.formulas` (`cantidad`, `fuentes`) y las frases literales de la spec. `SAVED_KINDS` no cambia. `describeRequest` no necesita cambios (si hace falta, que `cantidad` no salga en la lista: no se guarda).

**T2b.**
- `formulas.ts`: `loadTopicFormulas(supabase, topicId)` (tema con su asignatura, fórmulas por `position` y `created_at`, y archivos con `FILE_COLUMNS`; `null` si no existe o es ajeno).
- `addFormula(topicId, fd)` y `updateFormula(id, fd)` por `mutate()`: `text(fd, "title")` → «Escribe el título»; `cleanFormula(text(fd, "formula"))` vacío → «Escribe la fórmula»; comprueban los largos con `FormulaInput`; `addFormula` comprueba que el tema es visible («Tema no encontrado») y usa `nextPosition("topic_formulas", "topic_id", topicId, supabase)`.
- `saveFormulas(topicId, formulas)` (para el MCP), por `mutate()` y con variables de fuera como `saveTopicSummary`: comprueba el tema; lee las existentes del tema; valida que todas las `id` pertenecen al tema (si no, `invalid("Fórmula no encontrada: <id>")` sin escribir); edita las que llevan `id`; inserta las nuevas con posiciones consecutivas, omitiendo las repetidas (por `formulaKey`, contra la lista actual y contra las ya vistas en la llamada). Devuelve `{ topic: { title, subject_id }, creadas, editadas, omitidas }`.
- `ver_formulas_tema` y `guardar_formulas_tema` en `tools.ts`; el aviso solo si `creadas + editadas > 0`, con los títulos del contrato.
- `getSubjectDetail`: una consulta más a `topic_formulas` en el `Promise.all` de los contenidos, agrupada por tema (`groupBy`), y `formulas` en cada `TopicDetail`.

**T3.** `formulas.tsx`: `TopicFormulas` (servidor: estado vacío o lista de tarjetas, con `AskClaude kind="formulas"` y `FormSheet` «Añadir fórmula»; cada tarjeta con `<Markdown>` para `$$…$$` y para la explicación, y editar/borrar), `FormulaFields` y `FormulaPreview` (cliente, con `katex.renderToString(..., { displayMode: true, throwOnError: false })`; si falla muestra «No se entiende esta fórmula»). `FormSheet` tiene que dejar leer el valor del área de texto para la vista previa: si no lo permite, `FormulaFields` es un componente de cliente con su propio estado y un `name` en el campo. `tabs.tsx`: `underline` con `gap-3 md:gap-5`, texto de 13 px por debajo de `md` y `scrollIntoView({ inline: "center", block: "nearest" })` al elegir una pestaña. `page.tsx`: `apartado` acepta `formulas` además de `resumen`, y `topic-item.tsx` pasa `defaultTab` tal cual.

## Contratos para los tests
Se escriben antes que el código; `tsc` y el unit pueden estar en rojo en la rama hasta T2b.

```ts
// src/lib/types.ts
export type TopicFormula = Owned & { topic_id: string; title: string; formula: string; explanation: string | null; position: number };

// src/features/estudios/formula-input.ts (puro)
export const FormulaInput = z.object({
  titulo: z.string().trim().min(1, "Escribe el título").max(120, "El título es demasiado largo (máx. 120 letras)"),
  formula: z.string().trim().min(1, "Escribe la fórmula").max(2000, "La fórmula es demasiado larga (máx. 2 000 letras)"),
  explicacion: z.string().trim().max(600, "La explicación es demasiado larga (máx. 600 letras)").optional(),
});
export const FormulaItem = FormulaInput.extend({ id: z.string().uuid().optional() });
/** Quita los $ o $$ de los extremos y los espacios. */
export function cleanFormula(text: string): string;
/** Clave para detectar repetidas: sin $, sin espacios y en minúsculas. */
export function formulaKey(text: string): string;

// src/features/estudios/ask.ts
// AskKind += "formulas"
// ASK_FIELDS.formulas = [select "cantidad" default "normal" { clave, normal, todas }, select "fuentes" default "todo" { todo, teoria }]
// buildPrompt("formulas", { subject, topic, topicId }) → ver §2.2 de la spec, frases literales.

// src/features/estudios/formulas.ts (server-only)
export function loadTopicFormulas(supabase: Db, topicId: string): Promise<{
  topic: { id: string; title: string; subject_id: string }; subjectName: string;
  formulas: TopicFormula[]; files: StudyFileMeta[];
} | null>;

// src/features/estudios/actions.ts ("use server")
export function addFormula(topicId: string, fd: FormData): Promise<ActionResult>;     // campos title, formula, explanation
export function updateFormula(id: string, fd: FormData): Promise<ActionResult>;
export function saveFormulas(topicId: string, formulas: z.infer<typeof FormulaItem>[]):
  Promise<{ error: string } | { topic: { title: string; subject_id: string }; creadas: number; editadas: number; omitidas: string[] }>;
```

**MCP.**
- `ver_formulas_tema` · `{ topic_id }` · `{ tema, asignatura, formulas: [{ id, titulo, formula, explicacion }], archivos: [{ id, nombre, tipo, estado, leido }] }` o `{ error: "Tema no encontrado" }`.
- `guardar_formulas_tema` · `{ topic_id, formulas: z.array(FormulaItem).min(1).max(60) }` · `{ mensaje, creadas, editadas, omitidas }` o `{ error }`. Aviso: `kind: "claude"`; título «Claude ha añadido N fórmula(s) a «T»» / «Claude ha corregido N fórmula(s) de «T»» / «Claude ha actualizado las fórmulas de «T»»; cuerpo «Ya las tienes en la pestaña Fórmulas del tema.»; url `/estudios/asignatura/<subject_id>?tema=<topic_id>&apartado=formulas`. Descripciones: LaTeX sin `$`, leer antes `ver_formulas_tema`, no inventar.

## Orden de ejecución
```
Paso de tests → (T1 ∥ T2a) → T2b → T3 → T4
```
T1 y T2a no comparten archivos. T2b necesita el esquema de T1 y, para que `schemas.test.ts` pase, el kind de T2a. `actions.ts`, `queries.ts` y `tools.ts` solo los toca T2b; `tabs.tsx`, `topic-item.tsx` y `page.tsx`, solo T3.

## Plan de tests
Archivos nuevos: `src/features/estudios/formula-input.test.ts` (unit), `tests/integ/formulas-tema.test.ts` (integración, como `resumen-tema.test.ts`: usuarios A y B con `createTestUser()`, `runAsUser`, `tool.run(tool.input.parse(args))`, `quietOff`) y `tests/e2e/flujos/formulas.spec.ts` (e2e de flujo, solo `movil`, con `sembrar()` y los helpers de `fixtures.ts`). Crecen: `src/features/estudios/ask.test.ts`, `tests/unit/schemas.test.ts` y `tests/support/tables.ts`.

| CA | Test | Nivel | Archivo |
|----|------|-------|---------|
| CA-1 | `buildPrompt("formulas")` por defecto: contiene `topic_id`, `ver_formulas_tema`, `guardar_formulas_tema`, las dos frases por defecto y «no inventes ninguna»; sin `undefined` | unit | `ask.test.ts` |
| CA-2 | `cantidad: clave` + `fuentes: teoria` + extra → frases y «Además:»; `todas`; `cleanValues` con `cantidad: "xx"`; `isSavedKind("formulas")` false; `needsExtra` false | unit | `ask.test.ts` |
| CA-3 | `FormulaInput` y `FormulaItem`: límites (120/121, 2 000/2 001, 600/601, sin explicación), fórmula de solo `$$ $$` rechazada tras `cleanFormula`; `cleanFormula` y `formulaKey` con los ejemplos de la spec | unit | `formula-input.test.ts` |
| CA-4 | `guardar_formulas_tema.input`: rechaza 0 y 61 fórmulas, `topic_id` y `id` no uuid; acepta 60. La lista de herramientas de los mensajes suma las dos nuevas | unit | `schemas.test.ts` |
| CA-5 | `addFormula` ×2 y `updateFormula`: fila, `x^2` sin `$`, `position` creciente, mensajes de error sin insertar | integ | `formulas-tema.test.ts` |
| CA-6 | B contra el tema y las fórmulas de A: acciones, `deleteRow` y las dos herramientas; nada cambia y no hay aviso | integ | `formulas-tema.test.ts` («RLS») |
| CA-7 | `guardar_formulas_tema` con nuevas, una repetida con otro formato, una editada y una repetida en la llamada: `creadas`, `editadas`, `omitidas` y el aviso | integ | `formulas-tema.test.ts` («MCP») |
| CA-8 | Una `id` válida y otra inexistente: error, nada cambia, sin aviso | integ | `formulas-tema.test.ts` («MCP») |
| CA-9 | `ver_formulas_tema` con dos fórmulas y un archivo; con ninguna → `[]` | integ | `formulas-tema.test.ts` («MCP») |
| CA-10 | Borrar el tema borra sus fórmulas; `rls.test.ts` cubre la fila mínima | integ | `formulas-tema.test.ts`; `tables.ts` |
| CA-11 | Tema vacío: la pestaña está tras «Resumen», textos, «Pedir a Claude» (campos y mensaje) y «Añadir fórmula» | e2e | `formulas.spec.ts` |
| CA-12 | Fórmula sembrada con KaTeX; añadir sin recargar y tras recargar; editar el título; borrar | e2e | `formulas.spec.ts` |
| CA-13 | `?tema=&apartado=formulas` abre la pestaña; `tema` ajeno y `apartado` desconocido, sin error | e2e | `formulas.spec.ts` |

Tests que ya existen y cambian: `schemas.test.ts` (lista exacta, cambio querido). `mcp.test.ts` y `resumen-tema.test.ts` deben seguir en verde (*Docker*).

## Migraciones de BD
`supabase/migrations/20261210000000_formulas_tema.sql` (T1), posterior a `…_curriculum.sql`: el SQL de §6 de la spec. Producción: aplicar en el SQL editor **antes** de subir a `main`, y después reconectar el conector.

## Decisiones pendientes
No reabre ninguna DP de la spec.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión |
|---|----------|----------|---------------------------|----------|
| DP-P1 | Vista previa de la fórmula en la hoja | (a) componente de cliente con `katex.renderToString`; (b) llamar a una acción de servidor | (a): `katex` ya es dependencia y no hay red por cada letra (alta) | (a), aprobada con el plan (2026-12-12) |
| DP-P2 | ¿Dónde va la lectura de fórmulas para Claude? | (a) `formulas.ts` nuevo; (b) dentro de `summary.ts` | (a): `summary.ts` es del resumen (media) | (a), aprobada con el plan (2026-12-12) |
| DP-P3 | Posición de las nuevas | (a) `nextPosition` (al final), una a una en la hoja y consecutivas en `saveFormulas`; (b) por fecha de creación | (a): las ordena `position` y es el patrón de los contenidos (alta) | (a), aprobada con el plan (2026-12-12) |

## Riesgos de implementación
- **`FormSheet` y la vista previa:** si la hoja no deja leer lo que se escribe, hay que llevar el estado del área de texto dentro de `FormulaFields` (cliente). Se resuelve en T3.
- **Choque: `scrollIntoView` en `Tabs`** se ejecuta en el cliente al elegir; no debe mover la página en vertical (`block: "nearest"`).
- **Choque: `getSubjectDetail` lee la tabla nueva.** Sin la migración, la ficha falla (§7 de la spec): el orden de despliegue va en `ESTADO.md`.
- **Dedupe por `formulaKey`** compara texto, no matemáticas: `a+b` y `b+a` cuentan como distintas. Es lo esperado.
- **Integración y e2e sin ejecutar.** Lo delicado y puro (esquemas, mensajes, `cleanFormula`, `formulaKey`) va en unit, que corre en CI.
