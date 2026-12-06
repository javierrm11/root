# Spec 012 — Método de la profesora, títulos de tandas y tandas editables por Claude

> Estado: aprobada por el usuario (2026-12-06) · Fecha: 2026-12-06 · Backlog: #15 · Rama: `feat/012-teoria-profesora-titulos-editar-tandas`

## 1. Resumen
Tres cambios en el método de estudio con Claude:
1. **Método de la profesora.** Los tipos de ejercicio y sus guías tienen que salir de la teoría de la profesora (archivos del tema y guía docente de la asignatura), sin que Claude invente el método ni los pasos. Cada guía dice de quién es el método: **«Método de la profesora»**, con la fuente (archivo y página), o **«Método Claude»** cuando la profesora no lo explica y Claude lo resuelve a su manera.
2. **Título en cada tanda.** Hoy una tanda solo se distingue por «Test · 5 dic». Cada tanda tendrá un título que pone Claude («Test de Kruskal 1»), para diferenciarlas.
3. **Claude puede editar una tanda** que no te ha gustado (enunciados flojos, errores, demasiado fácil…), sin perder las respuestas de lo que no cambia. Los resúmenes y las guías ya los puede rehacer Claude (sustituyen al anterior): no cambia.

Es para el dueño y su pareja, cada uno con sus datos. Ahora, porque hoy Claude puede proponer un método propio sin avisar, y una tanda que sale mal solo se puede borrar y pedir otra.

## 2. Idea detallada

### 2.1 Método de la profesora o método Claude
- **Qué cuenta como «la teoría de la profesora»** (decisión del usuario): los archivos del tema (teoría, boletines y otros), más la guía docente y demás archivos de la sección **General** de la asignatura.
- **Mensajes de «Pedir a Claude»** (`ask.ts`):
  - *Tipos:* Claude lee antes la teoría del tema y la guía docente (herramienta `asignatura` y `leer_archivo`), y agrupa los ejercicios **como los agrupa la profesora**, no por su cuenta.
  - *Guía:* Claude basa los pasos en el método que explica la profesora (sus nombres, su notación y sus pasos). Guarda con `metodo = "profesora"` y la **fuente** (archivo y página de donde sale). Si la profesora **no explica** un método para ese tipo, lo resuelve a su manera y guarda con `metodo = "claude"`.
  - *Tanda:* los ejercicios se resuelven con el método de la guía de ese tipo y llevan título.
  - Las frases exactas están en 5 (backend) y las comprueban los tests.
- **`guardar_guia`** recibe dos campos nuevos:
  - `metodo`: `"profesora"` o `"claude"` (obligatorio);
  - `fuente`: texto de hasta 300 letras. **Obligatoria con `profesora`** (error: «Indica la fuente: el archivo y la página donde la profesora explica el método»). Con `claude` es opcional (sirve para decir por qué: «la teoría no explica este tipo»).
- **En la pantalla del tipo de ejercicio** (pestaña Guía), encima del texto:
  - con `profesora`: chip **«Método de la profesora»** y, debajo, «Fuente: …»;
  - con `claude`: chip **«Método Claude»** y la frase «No es el método de la profesora: es una forma de resolverlo que propone Claude.» (más la fuente/motivo, si hay);
  - guías anteriores (sin método): no sale nada (DP-10).
- Las lecturas de Claude (`resultados_practica`) devuelven `metodo_guia` y `fuente_guia` junto a la guía.
- No se puede **comprobar** que Claude haya leído de verdad la teoría: la fuente obligatoria y el mensaje son la garantía (riesgo en 8). En la app no se edita el método a mano.

### 2.2 Título de cada tanda
- `practice_sets.title` (texto de 1 a 120 letras, opcional en la base).
- **`crear_practica`** recibe `titulo` **obligatorio** (DP-5), que Claude escribe para que la tanda se distinga («Test de Kruskal 1», «Desarrollo: ciclos y árboles»).
- **Dónde se ve:**
  - lista de tandas del tipo de ejercicio: el título como línea principal y debajo «Test · 5 dic» (y el resultado a la derecha, como ahora);
  - cabecera de la pantalla de la tanda;
  - avisos de Claude («Claude te ha preparado la tanda «X»») y `resultados_practica`.
- **Tandas antiguas** (sin título): salen como **«Tanda N»**, siendo N su orden de creación dentro del tipo (la más antigua es la 1). Es solo de pantalla, no se guarda.
- Los títulos no son únicos. En la app no se renombran (solo Claude, al editar; DP-7).

### 2.3 Claude edita una tanda
- **Herramientas nuevas:**
  - `ver_practica { practice_set_id }`: título, modalidad, tipo, tema, si está terminada, aciertos y **cada ejercicio con su `id`**, enunciado, opciones, correcta, resultado, pista, solución, lo que marcó el usuario y si acertó.
  - `editar_practica { practice_set_id, titulo?, ejercicios? }`. `ejercicios` es la **lista completa** de cómo debe quedar la tanda (1 a 15), igual que en `crear_practica` más un `id` opcional por ejercicio.
- `resultados_practica` pasa a devolver el `id` y el `titulo` de cada tanda, para que Claude pueda encontrarla.
- **Reglas de la edición** (decisión del usuario: «conservar lo que no cambia»), ejercicio a ejercicio:

  | Caso | Qué pasa |
  |---|---|
  | Lleva `id` de un ejercicio de la tanda, y no cambian ni el enunciado ni las opciones | Se actualiza (pista, solución, resultado…) y **se conserva la respuesta** |
  | Lleva `id`, y en test cambia **solo** la opción correcta | Se conserva lo que marcó el usuario y se **recalcula si acertó** |
  | Lleva `id`, y cambia el enunciado o las opciones | Se actualiza y **se borra la respuesta** (queda sin responder) |
  | No lleva `id` | Ejercicio nuevo, sin responder |
  | Un ejercicio de la tanda no aparece en la lista | Se borra |
  | El `id` no es de esta tanda o está repetido | Error, no se cambia nada |

  - El orden de la lista es el orden de la tanda.
  - **La modalidad no se cambia** (DP-9): para pasar de test a desarrollo, Claude crea otra tanda.
  - Sin `ejercicios`, solo cambia el título. Sin `titulo`, se deja el que había.
- **Qué pasa con la nota y el estado** (DP-6):
  - Tanda **sin terminar**: nada más.
  - Tanda **terminada** y, tras editar, **todos los ejercicios respondidos**: sigue terminada; se recalculan `correct` y `total`, y el tipo queda «dominado» o «practicando» con el mismo criterio de siempre (`passed`, 80 %). **Precisión (DP-P7 del plan):** el estado del tipo solo se recalcula si la tanda editada es la última terminada de su tipo; si hay otra más reciente, el tipo no cambia.
  - Tanda **terminada** pero con algún ejercicio **sin responder** (nuevo o con respuesta borrada): **se reabre**: `finished_at`, `correct` y `total` quedan vacíos y aparece como «Sin terminar · N de M». El estado del tipo no se toca. El dominio del tema se recalcula solo (spec 010): una tanda sin terminar no cuenta.
- **Aviso al móvil** (`kind: claude`): «Claude ha cambiado la tanda «X»», con cuántos ejercicios quedan sin responder, y enlaza a la tanda.
- **Si Claude no hace falta para saber qué cambiar:** el botón de 2.4.

### 2.4 «Pedir cambios a Claude» en la tanda
- En la pantalla de la tanda, junto al título, botón **«Pedir cambios a Claude»** (`AskClaude`, `kind = "edit_practice"`), tanto si está sin terminar como terminada.
- Formulario:

  | Campo | Etiqueta | Opciones (por defecto en negrita) |
  |---|---|---|
  | `cambio` | Qué quieres cambiar | **Lo que escriba abajo** (`texto`) · Hacerla más fácil (`facil`) · Hacerla más difícil (`dificil`) · Revisar y corregir errores (`errores`) · Cambiar los que he fallado por otros nuevos (`nuevos`) |
  | `figuras` | Figuras | **Con figuras si hacen falta** (`si`) · Sin figuras (`no`) |

  Más el texto libre «Algo más (opcional)» (p. ej. «el 3 está mal enunciado»).
- **Mensaje:** «Con root: cambia la tanda «T» (practice_set_id S) del tipo «X» del tema «T» de A (exercise_type_id Y). Mírala antes con ver_practica. {frase del cambio} Edítala con editar_practica mandando la lista completa: conserva el id de los ejercicios que no cambian para que no pierda mis respuestas. No cambies la modalidad. Mantén el método de la guía del tipo.» Si `figuras = si`, la frase de figuras de siempre (con `exercise_type_id`).
- No se guarda en «Usados antes» (no está en `SAVED_KINDS`: cada tanda pide lo suyo).

### 2.5 Resúmenes y guías
Sin cambios de funcionamiento: Claude ya los sustituye con `guardar_resumen_tema` y `guardar_guia`, y la app tiene «Pedir cambios a Claude» en el resumen y «Pedir otra guía a Claude» en la guía. La única novedad es la etiqueta de método de la guía (2.1).

## 3. Criterios de aceptación
**Método de la profesora**
1. **CA-1.** El mensaje de «Pedir a Claude» de **tipos** pide leer la teoría del tema y la guía docente, y agrupar como la profesora (frase exacta en 5).
2. **CA-2.** El mensaje de **guía** pide basar los pasos en el método de la profesora, guardar con `metodo` y `fuente`, y usar `claude` solo si la profesora no lo explica (frase exacta en 5).
3. **CA-3.** El mensaje de **tanda** pide usar el método de la guía y poner `titulo`.
4. **CA-4.** `guardar_guia` exige `metodo`. Con `profesora` y sin `fuente` (o vacía) devuelve el error de 2.1 y **no guarda nada**. Con `claude` guarda sin fuente.
5. **CA-5.** Se guardan `guide_method` y `guide_source`; al guardar otra guía se sustituyen los dos.
6. **CA-6.** La pantalla del tipo muestra el chip y la fuente según 2.1; una guía sin método no muestra chip.
7. **CA-7.** `resultados_practica` devuelve `metodo_guia` y `fuente_guia`.

**Títulos**
8. **CA-8.** `crear_practica` exige `titulo` (1–120 letras, recortado); sin él, el esquema lo rechaza. Se guarda en `practice_sets.title`.
9. **CA-9.** La lista de tandas muestra el título (o «Tanda N» si no tiene) y debajo modalidad y fecha; la cabecera de la tanda muestra el título.
10. **CA-10.** `resultados_practica` y el aviso de `crear_practica` llevan el título.

**Editar**
11. **CA-11.** `ver_practica` devuelve la tanda con el `id` de cada ejercicio y lo marcado; con un id ajeno o inexistente, error «Tanda no encontrada».
12. **CA-12.** `editar_practica` aplica la tabla de 2.3 (conservar, recalcular, borrar respuesta, nuevo, borrar). Con un `id` repetido o de otra tanda, error y no cambia nada.
13. **CA-13.** Cambiar la modalidad no es posible: la herramienta no tiene ese campo y los ejercicios deben ser coherentes con la modalidad de la tanda (en test, opciones y correcta; si no, error).
14. **CA-14.** Tras editar una tanda terminada con todo respondido, `correct`/`total` se recalculan y el estado del tipo sigue el 80 %. Si queda algo sin responder, la tanda se reabre (sin `finished_at`, `correct` ni `total`) y el tipo no cambia de estado.
15. **CA-15.** Editar solo el título no toca ejercicios ni respuestas. Editar una tanda de otro usuario falla (RLS).
16. **CA-16.** `editar_practica` avisa al móvil con enlace a la tanda.
17. **CA-17.** «Pedir cambios a Claude» sale en la pantalla de la tanda y monta el mensaje de 2.4, con las frases exactas de 5; no se guarda en «Usados antes».
18. **CA-18.** Los mensajes de «Pedir a Claude» solo citan herramientas que existen (el test de la spec 002/011, ampliado con `edit_practice`).

## 4. Fuera de alcance
- Editar a mano en la app el título, el método o los ejercicios de una tanda.
- Cambiar la modalidad de una tanda existente.
- Título propio para guías y resúmenes (solo las tandas; decisión del usuario).
- Historial de versiones de una tanda, guía o resumen.
- Comprobar de forma automática que la guía coincide con el método de la profesora.
- Etiqueta de método en los tipos de ejercicio (la lleva la guía) o en el plan de exámenes.
- Marcar o reescribir las guías antiguas: se quedan sin etiqueta hasta que Claude las rehaga.

## 5. Cómo se implementaría
- **Enfoque:** dos columnas en `exercise_types`, una en `practice_sets`, un catálogo de métodos, dos herramientas MCP nuevas, cambios en `crear_practica` y `guardar_guia`, un `AskKind` nuevo y el texto de tres mensajes. La reconciliación de una edición es una función **pura**, para probarla sin base de datos.
- **Base de datos:** migración `supabase/migrations/20261208000000_metodo_guia_titulos_tandas.sql` (sección 6).
- **`src/lib/constants.ts`:** `GUIDE_METHODS = catalog({ profesora: { label: "Método de la profesora", … }, claude: { label: "Método Claude", … } })` con tono para el chip. Es un `check` de Postgres, no un enum: no va en `PAIRS` de `catalogos.test.ts`.
- **`src/lib/types.ts`:** `ExerciseType.guide_method: GuideMethod | null` y `guide_source: string | null`; `PracticeSet.title: string | null`.
- **`features/estudios/logic.ts`:** `practiceSetTitle(set, number)` («Tanda N» si no hay título).
- **`features/estudios/practice-edit.ts`** (nuevo, puro, sin `server-only`):
  - `PracticeEditInput = z.object({ titulo?, ejercicios?: z.array(PracticeItemInput.extend({ id: z.string().uuid().optional() })).min(1).max(15) })`.
  - `planPracticeEdit(mode, existing, incoming)` devuelve `{ updates, inserts, deletes, resets }` o `{ error }`; decide qué respuestas se conservan, cuáles se recalculan y cuáles se borran. Reutiliza la validación de test de `insertPractice` (se extrae a una función `checkItems(mode, items)` compartida).
  - `editOutcome(items, wasFinished)` decide si la tanda sigue terminada (con `correct`/`total`) o se reabre.
- **`features/estudios/practice.ts`:** `insertPractice` recibe `title`; `editPractice(supabase, setId, input)` (lee tanda e items, llama a `planPracticeEdit`, aplica updates, inserts y deletes y actualiza la tanda y, si procede, el estado del tipo con `passed`); `viewPractice(supabase, setId)` para `ver_practica`; `practiceHistory` añade `id` y `titulo`.
- **`features/estudios/actions.ts`:** `createPractice(typeId, mode, items, title)`, `saveGuide(typeId, guide, method, source)` (valida la fuente con `invalid()`), `updatePractice(setId, input)` por `mutate()`.
- **`features/mcp/tools.ts`:** `ver_practica`, `editar_practica`; cambios en `crear_practica` (`titulo`), `guardar_guia` (`metodo`, `fuente`), `resultados_practica` (ids, títulos, método) y las descripciones de `guardar_tipos_ejercicio` y `guardar_guia`.
- **`features/estudios/ask.ts`:**
  - `AskKind` suma `"edit_practice"` (no entra en `SAVED_KINDS`); `AskContext` suma `setId` y `setTitle`.
  - `ASK_FIELDS.edit_practice` y los mapas de frases:

    | Campo | Valor | Frase |
    |---|---|---|
    | `cambio` | `texto` | «Haz los cambios que te pido abajo.» |
    | `cambio` | `facil` | «Hazla más fácil.» |
    | `cambio` | `dificil` | «Hazla más difícil.» |
    | `cambio` | `errores` | «Revisa todos los ejercicios y corrige los errores.» |
    | `cambio` | `nuevos` | «Cambia por otros nuevos los ejercicios que he fallado y deja los demás como están.» |
  - Frases fijas nuevas (literales; los tests las comprueban tal cual):
    - tipos: «Lee la teoría del tema y la guía docente de la asignatura con asignatura y leer_archivo, y agrupa los ejercicios como los agrupa la profesora, sin inventar los grupos.»
    - guía: «Basa los pasos en el método que explica la profesora en la teoría y en la guía docente, con sus nombres, su notación y sus pasos, sin inventar nada. Guárdalo con metodo «profesora» y en fuente el archivo y la página de donde sale. Si la profesora no explica un método para este tipo, resuélvelo a tu manera y guárdalo con metodo «claude».»
    - tanda: «Resuelve los ejercicios con el método de la guía de este tipo y ponle un titulo corto que distinga la tanda.»
- **Frontend:**
  - `ejercicio/[id]/page.tsx`: chip y fuente sobre la guía (`MethodBadge`, dentro del panel); lista de tandas con título y numeración (`sets` viene de la más nueva a la más antigua: N = `sets.length − índice`).
  - `practica/[id]/page.tsx`: título en la cabecera y botón «Pedir cambios a Claude» (pasa `setId` y `setTitle` en el contexto).
  - `components/ask-claude.tsx` no cambia (usa `ASK_FIELDS` y `visibleFields`); `describeRequest` y `cleanValues` ya valen.
- **Reparto orientativo (≈6 tareas):**
  - T1: migración, `types.ts`, `GUIDE_METHODS` y tests de BD (CA-5, CA-8 parte de BD);
  - T2: `ask.ts` (frases, `edit_practice`) y test de mensajes (CA-1 a CA-3, CA-17, CA-18);
  - T3: método de la guía: `saveGuide`, `guardar_guia`, chip, `resultados_practica` (CA-4 a CA-7);
  - T4: títulos: `crear_practica`, `insertPractice`, `practiceSetTitle`, listas y cabecera (CA-8 a CA-10);
  - T5: `practice-edit.ts`, `editPractice`, `ver_practica`, `editar_practica`, aviso (CA-11 a CA-16);
  - T6: docs (`CLAUDE.md`, `docs/decisiones.md`, `ESTADO.md`).
  - T2 se puede hacer en paralelo con T3, T4 y T5 tras T1; T4 y T5 tocan `practice.ts`, así que T5 va después de T4.
- **Alternativas descartadas:**
  - *Método por tipo de ejercicio en vez de por guía:* el método vive en la guía (pasos), que es lo que Claude rehace; si se rehace la guía, cambia el método.
  - *Editar una tanda borrándola y creando otra:* pierde las respuestas y el historial.
  - *Editar de un ejercicio en un ejercicio:* más herramientas y llamadas; mandar la lista completa deja a Claude ver el conjunto y es lo que ya hace `crear_practica`.
  - *Título en guías y resúmenes:* el usuario lo descartó.

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `supabase/migrations/20261208000000_metodo_guia_titulos_tandas.sql`. No se edita ninguna migración aplicada.
  ```sql
  -- Título de cada tanda de práctica (lo pone Claude)
  alter table public.practice_sets
    add column title text check (title is null or char_length(title) between 1 and 120);

  -- De quién es el método de la guía: la profesora o Claude, y de dónde sale
  alter table public.exercise_types
    add column guide_method text check (guide_method in ('profesora', 'claude')),
    add column guide_source text check (guide_source is null or char_length(guide_source) <= 300);

  comment on column public.exercise_types.guide_method is 'Método de la guía: profesora (de su teoría) o claude (a su manera) (spec 012)';
  ```
  - Las filas actuales quedan con `NULL` en las tres columnas y siguen valiendo.
  - No hay tabla ni enum nuevos: `tests/support/tables.ts` y `catalogos.test.ts` no cambian.
- **API (MCP):**
  - Nuevas: `ver_practica { practice_set_id }` y `editar_practica { practice_set_id, titulo?, ejercicios? }`.
  - `crear_practica`: suma `titulo` (**obligatorio**). Un chat abierto con la versión antigua de la herramienta fallará hasta reconectar el conector: el error dice que falta `titulo`.
  - `guardar_guia`: suma `metodo` (obligatorio) y `fuente`. Mismo aviso de reconectar.
  - `resultados_practica`: suma `id` y `titulo` a cada tanda, y `metodo_guia` y `fuente_guia`.
- No hay rutas HTTP nuevas ni pantallas nuevas.
- **Orden de despliegue** (el usuario aplica la migración a mano):
  1. Aplicar la migración en Supabase (SQL editor) **antes** de subir el código. Es compatible con el código de ahora: solo añade columnas nulas.
  2. Comprobar: `select column_name from information_schema.columns where table_name in ('practice_sets','exercise_types') and column_name in ('title','guide_method','guide_source');` devuelve tres filas.
  3. Subir a `main` (Vercel despliega).
  4. **Reconectar el conector** en claude.ai para que vea las herramientas nuevas y los campos nuevos.
  - Si el código llegara antes que la migración: las pantallas del tipo y de la tanda fallarían al leer `title`/`guide_method` solo si se piden por nombre; `select("*")` no se rompe, pero guardar una guía o una tanda daría error. El orden 1 → 3 es obligatorio.

## 7. Choques con la app actual
- **Spec 006 / `SAVED_KINDS`:** `edit_practice` no se guarda; `claude_requests` y su `check` no cambian.
- **Spec 010 (dominio automático):** una tanda que se reabre deja de contar como «última terminada» del tipo; el dominio se recalcula solo. Es lo esperado.
- **`finishPractice`:** sigue igual (cierra y da el estado del tipo). `editPractice` reutiliza `passed` para no duplicar el 80 %.
- **`crear_practica` y `guardar_guia` pasan a exigir campos:** cambia el contrato con Claude; hace falta reconectar (sección 6).
- **`tests/unit/schemas.test.ts`:** el test «las herramientas que citan los mensajes de «Pedir a Claude» existen» compara con `toEqual` una lista exacta de herramientas citadas. Se cambia a propósito: suma `edit_practice` a los kinds y `ver_practica` y `editar_practica` a la lista, en orden alfabético.
- **Tests de ask existentes** (`ask.test.ts`): los mensajes de tipos, guía y tanda cambian de texto; se actualizan los que comparaban frases enteras.
- **`getExerciseTypeView`/`getPracticeView`** leen con `select("*")`: ya traen las columnas nuevas.
- **Caché de pantallas:** `editar_practica` va por `mutate()`, que en el contexto MCP no refresca; la app lo ve al volver (`RefreshOnReturn`) o al abrir el aviso, como el resto de lo que escribe Claude.
- **Borrado:** `deleteRow("practice_sets")` sigue borrando la tanda con sus ejercicios (cascada).

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Claude pone `profesora` sin haber leído la teoría y cita una fuente inventada | Media | Medio | El mensaje lo prohíbe, `fuente` es obligatoria (archivo y página, que el usuario puede comprobar) y `claude` es una salida legítima. No hay verificación automática (fuera de alcance) |
| La profesora no tiene teoría subida y todas las guías salen «Método Claude» | Media | Bajo | Es lo esperado y se ve; la guía vacía del tema ya avisa de subir antes la teoría |
| Una edición falla a medias (Supabase no tiene transacciones desde el cliente) | Baja | Medio | Se valida todo antes de escribir (ids, modalidad, opciones); el orden es actualizar, insertar, borrar y por último la tanda; si algo falla, Claude puede volver a mandar la lista completa y la edición es idempotente |
| Claude olvida los `id` y borra las respuestas | Media | Medio | Mensaje y descripción lo piden; `ver_practica` devuelve los ids; las respuestas solo se pierden en los ejercicios sin `id` o que cambian de enunciado |
| Un chat abierto con las herramientas viejas falla al guardar una guía o una tanda | Alta (una vez) | Bajo | Error claro; reconectar el conector (paso 4) |
| Se despliega el código antes de aplicar la migración | Baja | Medio | Orden de despliegue en la sección 6 |
| Integración y e2e no se ejecutan (sin Docker) y pueden quedar rotos sin que se note | Media | Medio | Se escriben siguiendo los tests vecinos; el unit (incluida `planPracticeEdit`, pura) y `tsc` corren en CI. Pasarlos en local en cuanto haya Docker |

## 9. Requiere diseño
**No.** No hay pantallas nuevas: un chip y una línea sobre la guía, el título como línea principal de cada tanda y un botón que ya existe (`AskClaude`) en la pantalla de la tanda.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 8/10 | Pedido por el usuario: guías fieles a la profesora (lo que cae en el examen) y tandas corregibles |
| Impacto en el objetivo del proyecto | 7/10 | Afina el método de estudio, que es el núcleo de Estudios |
| Urgencia / desbloquea otras | 5/10 | Mejora lo que se usa a diario con Claude |
| **Importancia** (media) | **6,7/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **6/10** | Migración mínima; la parte grande es la edición de tandas, con una función pura probable |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **6,5** | |

## 11. Decisiones pendientes
Ya decididas por el usuario (2026-12-06): al editar una tanda se **conservan las respuestas de lo que no cambia**; «la teoría de la profesora» son los **archivos del tema y la guía docente**, con la fuente citada; llevan título **solo las tandas**.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | Al editar una tanda, ¿qué pasa con las respuestas? | (a) conservar lo que no cambia; (b) reemplazar entera; (c) crear siempre otra | (a) | (a) · Elegida por el usuario (2026-12-06) |
| DP-2 | ¿Qué es la teoría de la profesora? | (a) archivos del tema + guía docente, citando la fuente; (b) solo los archivos del tema; (c) lo que se pegue en la petición | (a) | (a) · Elegida por el usuario (2026-12-06) |
| DP-3 | ¿Qué lleva título? | (a) solo las tandas; (b) tandas y guías; (c) tandas, guías y resúmenes | (a) | (a) · Elegida por el usuario (2026-12-06) |
| DP-4 | ¿Dónde se guarda el método? | (a) en la guía (`guide_method`, `guide_source`); (b) en el tipo de ejercicio | (a): el método son los pasos de la guía, y cambia cuando se rehace (alta) | Aprobada con la spec (2026-12-06) |
| DP-5 | ¿`titulo` es obligatorio al crear una tanda? | (a) sí, en la herramienta (la base lo admite vacío por las antiguas); (b) opcional con «Tanda N» | (a): el usuario quiere distinguirlas; las antiguas salen «Tanda N» (media) | Aprobada con la spec (2026-12-06) |
| DP-6 | Tanda terminada que queda con ejercicios sin responder tras editar | (a) se reabre y el tipo no cambia de estado; (b) se queda terminada con la nota anterior; (c) se reabre y el tipo vuelve a «practicando» | (a): la nota anterior ya no vale y no se pierde el progreso del tipo sin avisar (media) | Aprobada con la spec (2026-12-06) |
| DP-7 | ¿Se puede renombrar o editar la tanda a mano en la app? | (a) no, solo Claude (como resúmenes y guías); (b) sí, el título | (a): coherente con lo demás y menos pantallas (media) | Aprobada con la spec (2026-12-06) |
| DP-8 | ¿«Pedir cambios a Claude» se guarda en «Usados antes»? | (a) no; (b) sí | (a): cada petición es de una tanda concreta y no se reutiliza en otra (alta) | Aprobada con la spec (2026-12-06) |
| DP-9 | ¿Se puede cambiar la modalidad de una tanda al editarla? | (a) no: se crea otra; (b) sí | (a): los ejercicios de test y de desarrollo tienen campos distintos y las respuestas guardadas no valdrían (alta) | Aprobada con la spec (2026-12-06) |
| DP-10 | Guías anteriores (sin método) | (a) sin etiqueta hasta que Claude las rehaga; (b) etiqueta «Sin indicar» | (a): menos ruido; no se sabe cuál es su origen (media) | Aprobada con la spec (2026-12-06) |
