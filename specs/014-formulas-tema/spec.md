# Spec 014 — Fórmulas del tema

> Estado: aprobada (2026-12-12) · Fecha: 2026-12-12 · Backlog: #17 · Rama: `feat/014-formulas-tema`

## 1. Resumen
Cada tema de una asignatura tendrá una pestaña **«Fórmulas»** justo después de «Resumen». Es una lista de tarjetas: **título**, **fórmula** (LaTeX, ya pintada) y una **explicación breve**. Las rellena Claude por MCP leyendo la teoría y los boletines del tema, y el usuario puede **añadir, editar y borrar** las suyas a mano. Es para el dueño y su pareja, cada uno con sus datos. Ahora, porque las fórmulas hoy solo viven dentro del texto libre del resumen y no hay un sitio donde repasarlas rápido antes de un examen.

## 2. Idea detallada

### 2.1 La pestaña «Fórmulas»
- En la ficha de la asignatura, cada tema (`TopicPanel`) tiene estas pestañas, en este orden: **Archivos · Tipos · Contenidos · Resumen · Fórmulas**. La pestaña que se abre por defecto sigue siendo «Tipos».
- **Sin fórmulas:**
  - Texto: «Aún no hay fórmulas de este tema. Claude las saca de la teoría y los boletines del tema, o las añades tú a mano.»
  - Si el tema no tiene ningún archivo, debajo: «Sube antes la teoría en Archivos: es de donde las saca Claude.»
  - Dos botones: **«Pedir a Claude»** (`AskClaude`, `kind = "formulas"`) y **«Añadir fórmula»** (hoja con formulario).
- **Con fórmulas:** una lista de tarjetas en el orden en que se crearon (las nuevas, al final). Cada tarjeta:
  - el **título** en negrita;
  - la **fórmula** centrada y grande, como bloque de KaTeX (`$$…$$`), con desplazamiento horizontal si no cabe;
  - la **explicación** debajo, en texto pequeño (admite Markdown y `$x$` en línea);
  - a la derecha del título, **editar** (lápiz) y **borrar** (papelera, con confirmación «¿Borrar «T»?»).
  - Arriba o abajo de la lista, los mismos dos botones: «Pedir más a Claude» (sale con la lista ya creada) y «Añadir fórmula».
- **Hoja de añadir y editar** (`FormSheet`, un componente `FormulaFields` para los dos casos):

  | Campo | Etiqueta | Reglas |
  |---|---|---|
  | `title` | Título | obligatorio, 1 a 120 letras |
  | `formula` | Fórmula (LaTeX) | obligatorio, 1 a 2 000 letras; área de texto con fuente monoespaciada y la ayuda «Escríbela en LaTeX, sin $. Ej.: \frac{a}{b}» |
  | `explanation` | Explicación (opcional) | 0 a 600 letras |

  - Si la fórmula trae los `$` o `$$` de los extremos, se quitan al guardar (`cleanFormula`): lo que se guarda es el LaTeX a pelo.
  - Debajo de los campos sale una **vista previa** de la fórmula en vivo (KaTeX en el navegador), para ver si está bien escrita antes de guardar. Si el LaTeX no es válido, la vista previa lo dice («No se entiende esta fórmula») pero **se puede guardar igual**.
- Una fórmula con LaTeX inválido se pinta como la ve KaTeX (el texto en rojo, `throwOnError: false`, igual que en los resúmenes): no rompe la ficha.
- No hay reordenar a mano ni arrastrar. Las fórmulas no cuentan para el dominio del tema, ni salen en Hoy, el plan o el calendario.

### 2.2 «Pedir a Claude» para las fórmulas
- Formulario (`ASK_FIELDS.formulas`):

  | Campo | Etiqueta | Opciones (por defecto en negrita) |
  |---|---|---|
  | `cantidad` | Cuántas | Solo las clave (`clave`) · **Las importantes** (`normal`) · Todas las del tema (`todas`) |
  | `fuentes` | Qué leer | **Teoría y boletines** (`todo`) · Solo la teoría (`teoria`) |

  Más el texto libre «Algo más (opcional)» (p. ej. «solo las de probabilidad condicionada»).
- **Frases exactas** (literales; los tests las comprueban tal cual):

  | Campo | Valor | Frase |
  |---|---|---|
  | `cantidad` | `clave` | «Solo las que hay que saberse de memoria para el examen.» |
  | `cantidad` | `normal` | «Las importantes del tema, sin las que son un caso trivial de otra.» |
  | `cantidad` | `todas` | «Todas las que aparecen en el tema.» |
  | `fuentes` | `todo` | «Lee la teoría y los boletines del tema con leer_archivo.» |
  | `fuentes` | `teoria` | «Lee solo la teoría del tema con leer_archivo.» |

- **El mensaje** (`buildPrompt("formulas", …)`), separado por espacios:
  1. «Con root: hazme la lista de fórmulas del tema «T» de S (topic_id X).»
  2. «Mira antes con ver_formulas_tema las que ya hay y no repitas ninguna.»
  3. la frase de `fuentes`.
  4. la frase de `cantidad`.
  5. «De cada una: un titulo corto, la formula en LaTeX sin los $ y una explicacion breve (una o dos frases: qué es cada símbolo y cuándo se usa).»
  6. «Usa solo fórmulas que estén en la teoría o en los boletines: no inventes ninguna.»
  7. «Guárdalas con guardar_formulas_tema.»
  8. si hay texto libre: «Además: …».
- **No entra en «Usados antes»**: no está en `SAVED_KINDS` y el `check` de `claude_requests` no cambia.

### 2.3 Claude (MCP)
- **`ver_formulas_tema`** (nueva, solo lectura). Entrada `{ topic_id }`. Devuelve `tema`, `asignatura`, `formulas` (`id`, `titulo`, `formula`, `explicacion`) y `archivos` (`id`, `nombre`, `tipo`, `estado`, `leido`, para `leer_archivo` y `ver_pagina`). Si el tema no existe o es ajeno: `{ error: "Tema no encontrado" }`.
- **`guardar_formulas_tema`** (nueva). Entrada `{ topic_id, formulas: [{ id?, titulo, formula, explicacion? }] }`, de 1 a 60 fórmulas por llamada, con las mismas reglas de longitud que la hoja (`FormulaInput`).
  - **Sin `id`:** fórmula nueva, al final de la lista. Si ya hay una con la **misma fórmula** (comparando sin `$`, sin espacios y sin mayúsculas) o si viene repetida en la misma llamada, se **omite** y se devuelve en `omitidas` con su título; no se guarda dos veces.
  - **Con `id`:** edita esa fórmula (título, fórmula y explicación). Si alguna `id` no existe, no es de ese tema o es ajena, **no se guarda nada** y devuelve `{ error: "Fórmula no encontrada: <id>" }`.
  - No hay forma de borrar desde Claude: las borra el usuario en la app.
  - Avisa al móvil con `notify`, de tipo «claude», **solo si se creó o cambió alguna**: título «Claude ha añadido N fórmula(s) a «T»» (si solo editó: «Claude ha corregido N fórmula(s) de «T»»; si hizo las dos cosas, «Claude ha actualizado las fórmulas de «T»»), cuerpo «Ya las tienes en la pestaña Fórmulas del tema.», url `/estudios/asignatura/<subject_id>?tema=<topic_id>&apartado=formulas`.
  - Devuelve `{ mensaje, creadas, editadas, omitidas }`. Tema inexistente o ajeno: `{ error: "Tema no encontrado" }`, sin guardar ni avisar.
  - La descripción de la herramienta pide leer antes `ver_formulas_tema`, escribir el LaTeX sin `$` y no inventar fórmulas.
- `asignatura` y `resumen_de_hoy` **no** cambian (no llevan las fórmulas).

### 2.4 Abrir la pestaña desde el aviso
- `/estudios/asignatura/<id>?tema=<topic_id>&apartado=formulas` abre la ficha con ese tema y su pestaña «Fórmulas». Es la misma lógica que `apartado=resumen` (spec 011): un `apartado` desconocido o un `tema` ajeno se ignoran sin error.

### 2.5 Que quepan las cinco pestañas
- Con cinco pestañas el texto mide unos 360 px y la tarjeta del iPhone ofrece unos 317. Por debajo de `md`, las pestañas subrayadas (`underline` de `components/ui/tabs.tsx`) pasan a **13 px** y a un hueco de **12 px** (`gap-3`), y siguen con `md:gap-5` en adelante. Si aun así no cabe, la barra se desplaza (ya lo hace, sin barra visible) y la pestaña activa se centra al elegirla (`scrollIntoView({ inline: "center" })`).
- Esto cambia el aspecto de las pestañas de la tarjeta del tipo de ejercicio y la asignatura (también usan `underline`): se comprueba a mano que no se rompen.

### 2.6 Borrado
- Al borrar el tema o la asignatura, sus fórmulas caen en cascada (no hay archivos). Borrar una fórmula es `deleteRow("topic_formulas", id)`.

## 3. Criterios de aceptación

| Id | Dado | Cuando | Entonces | Nivel de test |
|----|------|--------|----------|---------------|
| CA-1 | el contexto de un tema y los valores por defecto | se llama a `buildPrompt("formulas", ctx)` | empieza por «Con root:» y contiene `topic_id T`, `ver_formulas_tema`, `guardar_formulas_tema`, «Lee la teoría y los boletines del tema con leer_archivo.», «Las importantes del tema, sin las que son un caso trivial de otra.» y «no inventes ninguna»; no contiene `undefined` | unit |
| CA-2 | `ASK_FIELDS.formulas` | `buildPrompt` con `cantidad: clave`, `fuentes: teoria` y texto libre «solo probabilidad»; con `cantidad: todas`; `cleanValues` con `cantidad: "xx"`; `describeRequest`; `isSavedKind("formulas")` | contiene «Solo las que hay que saberse de memoria para el examen.», «Lee solo la teoría del tema con leer_archivo.» y «Además: solo probabilidad»; con `todas`, «Todas las que aparecen en el tema.»; `cleanValues` devuelve `cantidad: "normal"` y `fuentes: "todo"`; `isSavedKind` es false; `needsExtra("formulas")` es false | unit |
| CA-3 | `FormulaInput` y `cleanFormula` | se validan entradas | rechaza título vacío o de 121 letras, fórmula vacía (o de solo espacios y `$`) o de 2 001, explicación de 601; acepta 120, 2 000 y 600, y explicación ausente; `cleanFormula("$$ \\frac{a}{b} $$")` es `\frac{a}{b}` y `cleanFormula("$x^2$")` es `x^2`; la clave de duplicado (`formulaKey`) es igual para `$$a + b$$` y `A+B` | unit |
| CA-4 | los esquemas MCP | se miran | `guardar_formulas_tema` rechaza 0 fórmulas, 61, `topic_id` que no es uuid y `id` que no es uuid, y acepta 60; todas las herramientas citadas por el mensaje de CA-1 existen en `MCP_TOOLS` (la lista de `schemas.test.ts` suma `ver_formulas_tema` y `guardar_formulas_tema`) | unit |
| CA-5 | un tema propio | `addFormula` con título, fórmula `$$x^2$$` y sin explicación; luego otra con explicación; luego `updateFormula` de la primera | las dos filas existen, la fórmula guardada es `x^2`, la segunda tiene `position` mayor, la edición cambia lo editado y deja lo demás; `addFormula` sin título o sin fórmula devuelve «Escribe el título» / «Escribe la fórmula» y no inserta | integ |
| CA-6 | un tema del usuario A | B llama a `addFormula`, `updateFormula` (con el id de una fórmula de A), `deleteRow("topic_formulas", idDeA)`, `ver_formulas_tema` y `guardar_formulas_tema` | las acciones y herramientas devuelven «Tema no encontrado» / «Fórmula no encontrada» o no hacen nada; las fórmulas de A no cambian y no se crea ningún aviso | integ |
| CA-7 | un tema propio con una fórmula | `guardar_formulas_tema` con dos nuevas (una repetida de la existente con otro formato `$$ X^2 $$`), una editada por `id` y una repetida dentro de la misma llamada | crea solo las nuevas distintas, edita la que lleva `id`, `omitidas` trae los títulos de las repetidas, `creadas` y `editadas` cuadran, y hay un aviso `kind = "claude"` con el título del contrato y la url con `apartado=formulas` | integ |
| CA-8 | una llamada con una `id` válida y otra inexistente | `guardar_formulas_tema` | devuelve `{ error: "Fórmula no encontrada: <id>" }`, no cambia nada (ni la válida) y no avisa | integ |
| CA-9 | un tema con dos fórmulas y un archivo | `ver_formulas_tema` | devuelve `formulas` con `id`, `titulo`, `formula` y `explicacion` en orden, y el archivo con su `id` y `leido`; en un tema sin fórmulas, `formulas` es `[]` | integ |
| CA-10 | un tema con fórmulas | se borra el tema | no quedan filas de `topic_formulas` de ese tema; con RLS, una fila de otro usuario no se ve (`rls.test.ts` con su fila mínima en `tests/support/tables.ts`) | integ |
| CA-11 | un tema sin fórmulas ni archivos (sembrado), en el móvil | se abre la ficha y se pulsa «Fórmulas» | la pestaña está justo después de «Resumen»; sale el texto de «Aún no hay fórmulas…», «Sube antes la teoría…», «Pedir a Claude» (cuya hoja tiene «Cuántas» y «Qué leer» y cuyo mensaje contiene `guardar_formulas_tema`) y «Añadir fórmula» | e2e |
| CA-12 | un tema con una fórmula sembrada, en el móvil | se pulsa «Fórmulas»; se añade una (título, `\frac{a}{b}`, explicación); se recarga; se edita su título; se borra con confirmación | la sembrada se ve con su fórmula pintada por KaTeX (`.katex` presente); la nueva sale tras añadirla sin recargar y sigue tras recargar; el título editado se ve; tras borrar desaparece | e2e |
| CA-13 | la ficha de una asignatura en el móvil | se abre `/estudios/asignatura/<id>?tema=<T>&apartado=formulas`, y luego con `?tema=<uuid ajeno>&apartado=nada` | en la primera, «Fórmulas» tiene `aria-selected="true"` y su contenido visible; en la segunda, la ficha se abre como sin parámetros, sin error | e2e |

## 4. Fuera de alcance
- Reordenar las fórmulas a mano, agruparlas por apartados, buscarlas o marcarlas como «ya me la sé».
- Que las fórmulas cuenten para el dominio del tema, salgan en Hoy, en el plan o en el calendario, o tengan un modo de repaso/test.
- Que Claude borre fórmulas por MCP (las borra el usuario).
- Importar las fórmulas del texto de un resumen existente (Claude puede leer el resumen y listarlas con «Pedir a Claude»).
- Figuras o imágenes dentro de la tarjeta; Markdown en el título o en la fórmula (la explicación sí lo admite).
- Una pestaña de fórmulas a nivel de asignatura (solo por tema).
- Exportar o imprimir una hoja de fórmulas.
- Guardar las peticiones de fórmulas en «Usados antes».

## 5. Cómo se implementaría
- **Enfoque:** tabla propia `topic_formulas` (una fila por fórmula, con RLS por `user_id` y borrado en cascada con el tema). Lecturas con `getSubjectDetail` (una consulta más, como los contenidos). Escrituras por `mutate()`, y dos herramientas MCP con el patrón de `guardar_resumen_tema`.
- **Backend:**
  - `features/estudios/formula-input.ts` (puro): `FormulaInput` (zod), `cleanFormula(text)` y `formulaKey(text)`.
  - `features/estudios/actions.ts`: `addFormula(topicId, fd)`, `updateFormula(id, fd)` (con `text`/`optText` de `lib/form.ts`; comprueba que el tema es visible antes de insertar, por la FK sin RLS del backlog #4) y `saveFormulas(topicId, formulas)` para el MCP (devuelve lo que necesita el aviso con variables de fuera, como `saveTopicSummary`).
  - `features/common/actions.ts`: `topic_formulas` en `DELETABLE`.
  - `features/estudios/queries.ts`: `TopicDetail` gana `formulas: TopicFormula[]` y `getSubjectDetail` los lee en el `Promise.all` de los contenidos. Para `ver_formulas_tema`, `loadTopicFormulas(supabase, topicId)` (en `summary.ts` o en un `formulas.ts` nuevo, `server-only`), con los archivos por `FILE_COLUMNS`.
  - `features/mcp/tools.ts`: `ver_formulas_tema` y `guardar_formulas_tema`.
  - `lib/types.ts`: `TopicFormula = Owned & { topic_id, title, formula, explanation: string | null, position }`.
- **Frontend:**
  - `features/estudios/ask.ts`: `AskKind` gana `"formulas"`; `ASK_FIELDS.formulas`, las frases y el texto de `buildPrompt`. No entra en `SAVED_KINDS`.
  - `features/estudios/components/formulas.tsx`: `TopicFormulas` (estado vacío, tarjetas, botones), `FormulaFields` y la vista previa (componente de cliente que usa `katex` directamente con `renderToString` y `throwOnError: false`). Las tarjetas pintan la fórmula con `<Markdown>` (`$$…$$`) para reutilizar KaTeX y `.md`.
  - `components/topic-item.tsx`: pestaña «Fórmulas» al final; `defaultTab` admite `"formulas"`.
  - `components/ui/tabs.tsx`: `underline` con `gap-3 md:gap-5`, texto de 13 px por debajo de `md` y `scrollIntoView` de la pestaña activa.
  - `app/(app)/estudios/asignatura/[id]/page.tsx`: `apartado === "formulas"` pasa `defaultTab = "formulas"` (mismo patrón que `resumen`).
- **Docs:** `CLAUDE.md` (Estudiar con Claude: fórmulas del tema; migración), `docs/decisiones.md` (D-039), `docs/backlog.md` (#17) y `ESTADO.md`.
- **Reparto orientativo (≈4 tareas):**
  - T1: migración, `types.ts`, `formula-input.ts`, `DELETABLE` y fila mínima en `tables.ts` (CA-3, CA-10).
  - T2: `ask.ts` (CA-1, CA-2) y `schemas.test.ts` (CA-4) con las dos herramientas MCP y `saveFormulas`/`loadTopicFormulas` (CA-4 a CA-9).
  - T3: pantalla: `formulas.tsx`, pestaña, tabs que caben, `?apartado=formulas` y `addFormula`/`updateFormula` (CA-5, CA-6, CA-11 a CA-13).
  - T4: docs.
  - T1 y la parte de `ask.ts` de T2 pueden ir en paralelo; T3 depende de T1.
- **Alternativas descartadas:**
  - *Guardar las fórmulas dentro de `topics` (jsonb):* no se puede editar una a una con las acciones genéricas y RLS no ayuda; una tabla encaja con el patrón de `topic_contents`.
  - *Que sean solo del resumen (Markdown):* no se ven como lista de tarjetas ni se editan a mano.
  - *`guardar_formulas_tema` que sustituye la lista entera (como el resumen):* borraría las fórmulas que el usuario añadió a mano.

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `supabase/migrations/20261210000000_formulas_tema.sql`.
  ```sql
  create table public.topic_formulas (
    like private.owned including all,
    topic_id    uuid not null references public.topics (id) on delete cascade,
    title       text not null check (char_length(title) between 1 and 120),
    formula     text not null check (char_length(formula) between 1 and 2000),
    explanation text check (explanation is null or char_length(explanation) <= 600),
    position    integer not null default 0
  );
  create index on public.topic_formulas (topic_id, position);
  select private.setup_owned_table('public.topic_formulas');
  ```
  - Solo crea una tabla: es compatible con el código de ahora. Bajada: `drop table public.topic_formulas`.
  - Fila mínima en `tests/support/tables.ts`: `topic_formulas: async (db) => ({ topic_id: await topic(db), title: "Fórmula", formula: "x" })`. No hay enum nuevo.
- **API (MCP):** nuevas `ver_formulas_tema` y `guardar_formulas_tema`. Ninguna herramienta existente cambia.
- **Orden de despliegue** (el usuario aplica la migración a mano): aplicar la migración en Supabase → subir a `main` → reconectar el conector en claude.ai. Si el código llegara antes que la migración, la ficha de **todas** las asignaturas fallaría al leer `topic_formulas`: el orden es obligatorio.

## 7. Choques con la app actual
- **Orden de despliegue:** como la ficha lee la tabla nueva, subir el código sin la migración rompe la ficha (a diferencia de la 011). Se avisa en `ESTADO.md` y al entregar.
- **`tabs.tsx`:** el cambio de tamaño y hueco de `underline` afecta a todas las pestañas subrayadas (ficha de asignatura y del tipo de ejercicio). Se comprueba a mano.
- **D-029 (dominio automático):** las fórmulas no son una señal del dominio. No cambia.
- **Spec 011 (`apartado=`):** se extiende el parámetro con un valor más; `resumen` sigue igual.
- **Carga instantánea:** la lista de fórmulas va dentro de la ficha cacheada (`screenCache()`) y `mutate()` ya la invalida; no hace falta nada a mano.
- **Backlog #4 (FK sin RLS):** `topic_formulas.topic_id` es otra FK; `addFormula` y `saveFormulas` comprueban que el tema es visible antes de insertar.
- **Tests existentes:** `tests/unit/schemas.test.ts` (lista exacta de herramientas y de kinds, cambio querido) y `tests/integ/rls.test.ts` (necesita la fila mínima).

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Las cinco pestañas no caben en el iPhone | Alta | Medio | 13 px y hueco de 12 px; si no, la barra se desplaza y centra la activa; se mira a mano |
| El LaTeX de Claude sale mal escrito (`\\` de más, `$` dentro) y la fórmula sale en rojo | Media | Bajo | `cleanFormula` quita los `$` de los extremos; la descripción pide LaTeX sin `$`; el usuario edita la fórmula con vista previa |
| Claude repite fórmulas cada vez que se le pide más | Media | Bajo | El mensaje le pide mirar `ver_formulas_tema`, y el servidor omite las repetidas (`formulaKey`) |
| Se despliega el código antes que la migración | Baja | Alto | Orden de despliegue en la sección 6 y aviso en `ESTADO.md` |
| Una fórmula de miles de símbolos se desborda de la tarjeta | Baja | Bajo | Tope de 2 000 letras y desplazamiento horizontal del bloque KaTeX (`.md .katex-display`) |
| Integración y e2e no se ejecutan (sin Docker, D-020) | Media | Medio | Se escriben siguiendo los tests vecinos (`resumen-tema.test.ts`, `figuras-tema.spec.ts`); el unit y `tsc` corren en CI |

## 9. Requiere diseño
**No.** Es una pestaña más dentro de la tarjeta del tema, con tarjetas hechas con las mismas primitivas (`Row`/superficies, `FormSheet`, `ActionButton`, `AskClaude`, `<Markdown>`). Lo único visual nuevo es la vista previa de la fórmula en la hoja.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 7/10 | Pedido por el usuario; repasar fórmulas rápido es lo que más se usa antes de un examen |
| Impacto en el objetivo del proyecto | 6/10 | Completa el tema (archivos, tipos, contenidos, resumen) con lo que faltaba |
| Urgencia / desbloquea otras | 3/10 | No bloquea nada |
| **Importancia** (media) | **5,3/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **7/10** | Una tabla, dos herramientas con patrón conocido y una pestaña; ~4 tareas |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,9** | |

## 11. Decisiones pendientes
Ya decidido por el usuario (2026-12-12): la pestaña va **al lado de «Resumen»**; cada fórmula lleva título, fórmula y explicación breve; la rellenan **Claude y él a mano**; se ven como **tarjetas**.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Dónde se guardan? | (a) tabla `topic_formulas`; (b) jsonb en `topics` | (a): editar una a una con RLS y el patrón de `topic_contents` (alta) | (a) · Decidida por el planificador |
| DP-2 | ¿Claude puede borrar o sustituir la lista? | (a) solo añadir y editar por `id`; (b) sustituir todo como el resumen | (a): no borra lo que el usuario escribió a mano (alta) | (a) · Decidida por el planificador |
| DP-3 | Fórmula repetida | (a) el servidor la omite y la lista en `omitidas`; (b) se guarda igual | (a): pedir «más» no llena de duplicados (media) | (a) · Decidida por el planificador |
| DP-4 | Cómo se escribe la fórmula | (a) LaTeX sin `$` con vista previa en la hoja; (b) editor visual | (a): sin dependencias nuevas, y es lo que ya usa Claude en los resúmenes (media) | (a) · Decidida por el planificador |
| DP-5 | ¿Peticiones a Claude en «Usados antes»? | (a) no; (b) sí (cambia el `check`) | (a): son solo dos opciones y no compensa tocar la migración (media) | (a) · Decidida por el planificador |
| DP-6 | Cinco pestañas en el iPhone | (a) 13 px, hueco de 12 px y, si no cabe, desplazar y centrar la activa; (b) renombrar «Contenidos» | (a): no cambia nombres que ya conoce (media) | (a) · Decidida por el planificador |
