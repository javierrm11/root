# Spec 010 — Temas de cada examen y dominio automático

> Estado: aprobada · Fecha: 2026-12-03 · Backlog: #13 · Rama: `feat/010-examenes-por-temas-y-dominio-auto`

## 1. Resumen
Dos mejoras de Estudios que corrigen cálculos que hoy salen mal:
- **Temas de cada examen.** Al crear o editar un examen se eligen los temas que entran. Si no se marca ninguno, entran todos, como hasta ahora. «Cuándo empezar», «Toca estudiar», el % del examen y «Reorganizar lo atrasado» pasan a contar solo esos temas.
- **Dominio automático.** El dominio (0–5) de cada tema se calcula solo con cuatro datos: tipos de ejercicio dominados, nota de las últimas tandas, contenidos marcados y boletines hechos. Se puede fijar a mano y volver a automático cuando se quiera.

Es para el dueño y su pareja: cada uno con sus datos.

## 2. Idea detallada

### 2.1 Temas de cada examen
- **Formulario del examen** (Exámenes › Añadir, asignatura › Exámenes, y Editar): debajo de la asignatura aparece «Temas que entran», con una pastilla por tema de esa asignatura, en orden. Se pueden marcar varias.
  - Debajo pone: «Sin marcar ninguno, entran todos».
  - En la pestaña Exámenes, al cambiar la asignatura del desplegable, las pastillas cambian a los temas de la nueva. Las marcas de la anterior se pierden.
  - Si la asignatura no tiene temas, sale «Esta asignatura aún no tiene temas: entrarán todos los que añadas».
- **Fila del examen** (Exámenes y dentro de la asignatura): enseña los temas que entran, con sus títulos separados por comas y recortados si son muchos, o «Todos los temas».
- **Qué cambia en los cálculos.** Los **temas del examen** son los marcados que sigan existiendo y sean de la asignatura. Si no queda ninguno, son todos los temas de la asignatura.
  - **«Cuándo empezar»** (`startAdvice`, pestaña Exámenes y `estudios` del MCP) usa el dominio de los temas del examen.
  - **% del examen** (`getNextExam`: cabecera de Estudios y resumen de Hoy) usa el dominio de los temas del examen. El % de la asignatura (tarjetas de Asignaturas, objetivos) sigue usando todos sus temas.
  - **«Toca estudiar»** (Hoy, `getPriorityTopics`): cada tema usa el **examen próximo más cercano que lo incluye**. Un tema que no entra en ningún examen próximo no sale.
  - **«Reorganizar lo atrasado»** (`rescheduleOverdue`): una tarea con tema va antes del examen más cercano que incluye ese tema. Una tarea sin tema, o cuyo tema no está en ningún examen, sigue la regla de hoy: el examen más cercano de su asignatura o, si no hay, la próxima semana.
- **Borrar un tema** que estaba marcado en un examen: el examen se queda con los demás. Si era el único, entran todos.
- **Claude (MCP):**
  - `crear_examen` acepta `temas` (ids de tema, opcional).
  - `estudios` y `asignatura` devuelven en cada examen sus `temas` (id y título) y `todos_los_temas: true/false`.
  - Un id de tema de otra asignatura da el error «El tema … no es de esta asignatura».

### 2.2 Dominio automático
- **Cálculo.** Cada tema tiene un **dominio calculado** de 0 a 5. Sale de la media ponderada de las señales que tenga el tema; las que no tiene no cuentan:

  | Señal | Valor de 0 a 1 | Cuándo existe | Peso |
  |---|---|---|---|
  | Tipos dominados | dominados / tipos | el tema tiene tipos de ejercicio | 3 |
  | Nota de las tandas | media, por tipo, de aciertos ÷ total de su **última tanda terminada** (0 si el tipo no tiene ninguna) | el tema tiene tipos de ejercicio | 3 |
  | Contenidos | marcados / contenidos | el tema tiene contenidos | 2 |
  | Boletines | (hechos + ½ · en curso) / boletines | el tema tiene boletines | 2 |

  Dominio calculado = `round(5 × Σ(valor × peso) / Σ(peso de las señales que existen))`. Sin ninguna señal, 0.
- **Valor que usa la app (dominio efectivo).** Si el tema está en automático, es el calculado; si se fijó a mano, es el manual. Es el que usan todas las pantallas, el MCP, «Toca estudiar», «Cuándo empezar», el estado del tema (Dominado, Repasar, Prioridad…) y los objetivos de «Dominio de una asignatura».
- **En la ficha del tema** (`MasteryPicker`):
  - En automático, el resumen dice «Dominio 3/5 · auto». Al abrirlo, sale el desglose en una línea (p. ej. «2/4 tipos · tandas 65 % · 3/5 contenidos · 1/2 boletines», solo con las señales que existen) y los 5 puntos.
  - Tocar un punto lo fija a mano: «Dominio 4/5 · a mano». Al abrirlo sale «Calculado: 2/5» y el botón **«Volver a automático»**.
  - Se quita el aviso de «dominio sugerido · Aplicar» de la pestaña Tipos de ejercicio (`suggestedMastery`): lo sustituye esto.
- **Se actualiza solo.** Como se calcula al leer, cambia en cuanto cambia una señal: al terminar o responder una tanda, al marcar un contenido, al pasar un boletín de estado, o cuando Claude guarda tipos o tandas por MCP. No hace falta tocar ninguna acción para recalcularlo.
- **Claude (MCP):**
  - `asignatura` devuelve por tema `dominio` (efectivo), `dominio_calculado` y `dominio_automatico` (true/false).
  - `actualizar_dominio_tema` sigue fijándolo a mano. Con `mastery: null` lo vuelve a automático.
- **Temas que ya existen** (migración): ver DP-2.

## 3. Criterios de aceptación

| Id | Dado | Cuando | Entonces | Nivel de test |
|----|------|--------|----------|---------------|
| CA-1 | señales de un tema | se calcula `computeMastery` | aplica la fórmula de 2.2: sin señales da 0; solo contenidos 3/5 da 3; 4 tipos con 2 dominados y últimas tandas 100 %, 90 %, 50 % y ninguna, más 1 boletín hecho de 2, da `round(5 × (0,5·3 + 0,6·3 + 0,5·2) / 8)` = 3 | unit |
| CA-2 | un tema sin boletines ni contenidos y con todos sus tipos dominados al 100 % | se calcula | da 5: las señales que faltan no restan | unit |
| CA-3 | un tema en automático | se termina una tanda, se marca un contenido o un boletín pasa a «hecho» | `getSubjectDetail` devuelve el nuevo dominio sin más acciones | integ |
| CA-4 | un tema en automático | se llama a `setMastery(tema, 4)` | queda «a mano» con 4 aunque cambien sus señales; `resetMastery(tema)` lo devuelve al calculado | integ |
| CA-5 | un tema a mano con 5 y calculado 1 | se leen Hoy («Toca estudiar»), el % de la asignatura, «Cuándo empezar» y un objetivo de dominio de asignatura | todos usan 5 (el efectivo) | integ |
| CA-6 | la ficha de una asignatura con un tema en automático | se abre el dominio, se toca un punto y luego «Volver a automático» | primero sale «auto» con el desglose; tras tocar, «a mano» y «Calculado: N/5»; al volver, «auto» otra vez. El aviso «dominio sugerido · Aplicar» ya no existe | e2e |
| CA-7 | el MCP | se llama a `asignatura` y a `actualizar_dominio_tema` con `mastery: null` | `asignatura` trae `dominio`, `dominio_calculado` y `dominio_automatico`; el tema vuelve a automático | integ |
| CA-8 | temas con el esquema anterior (con y sin señales, con dominio 0 y mayor que 0) | se aplica la migración | quedan en automático o a mano según DP-2, y su dominio efectivo coincide con lo esperado | integ |
| CA-9 | un examen con temas marcados, o sin ninguno | se calculan sus temas (`examTopics`) | son los marcados que existen en la asignatura; si no queda ninguno, todos los de la asignatura | unit |
| CA-10 | una asignatura con temas A y B | se guarda un examen marcando A, y otro con un tema de otra asignatura | el primero guarda A; el segundo falla con «El tema … no es de esta asignatura» y no se guarda | integ |
| CA-11 | temas 1–2 con dominio 5 y 3–4 con 0; un parcial solo con 1–2 | se lee la pestaña Exámenes | el consejo del parcial es «Lo tienes dominado: solo repasa», y el % del examen (`getNextExam`) es 100 | integ |
| CA-12 | un parcial (temas 1–2) en 5 días y un final (sin temas, es decir, todos) en 30 | se calcula «Toca estudiar» | los temas 1–2 usan los 5 días del parcial y los 3–4 los 30 del final | integ |
| CA-13 | un parcial con el tema 1 y ningún otro examen próximo de la asignatura | se calcula «Toca estudiar» | solo sale el tema 1 | integ |
| CA-14 | una tarea atrasada del tema 3, un parcial (temas 1–2) mañana y un final (todos) dentro de 20 días | se reorganiza lo atrasado | la tarea va a un día entre hoy y el día antes del final, no del parcial | unit |
| CA-15 | un examen con los temas A y B | se borra A, y luego B | el examen queda con B; luego, con todos los temas | integ |
| CA-16 | la ficha de una asignatura con 3 temas | se crea un examen marcando 2 temas, y luego se edita y se desmarcan | la fila enseña los títulos de esos 2; después, «Todos los temas» | e2e |
| CA-17 | la pestaña Exámenes con dos asignaturas | en «Nuevo examen» se cambia de asignatura | las pastillas pasan a los temas de la nueva y las marcas anteriores se pierden | e2e |
| CA-18 | el MCP | se llama a `crear_examen` con `temas`, y después a `estudios` y `asignatura` | el examen guarda los temas, y las dos herramientas devuelven `temas` y `todos_los_temas` | integ |

## 4. Fuera de alcance
- Calcular «Cuándo empezar» con el tiempo de estudio real (la mejora 2 de la lista).
- Que el dominio caduque o pida repaso con el tiempo (mejora 3).
- Pesos de las señales configurables desde Ajustes.
- Historial o gráfica de la evolución del dominio.
- Peso de cada examen en la nota final, ECTS o medias (mejora 9).
- «Toca practicar» en Hoy (mejora 8).
- Que `crear_plan_estudio` reparta las tareas según los temas de cada examen: Claude ya ve los temas con `estudios` y `asignatura`, y decide.
- Elegir temas en la captura rápida o en el calendario.

## 5. Cómo se implementaría
- **Enfoque:**
  - El dominio efectivo se **calcula al leer**, en un solo sitio, y no se guarda.
  - Los temas del examen se guardan en el propio examen y se resuelven al leer con una función pura.
- **Backend:**
  - `features/estudios/logic.ts`:
    - `computeMastery(señales)`, que devuelve el valor y el desglose. Los pesos van en constantes.
    - `effectiveMastery(topic, calculado)`.
    - `examTopics(exam, temasDeLaAsignatura)`.
    - `rescheduleOverdue` recibe, además, el examen más cercano por tema: `examByTopic: Map<topicId, fecha>`. Si la tarea tiene tema y está en el mapa, manda ese; si no, el de la asignatura.
    - Se quita `suggestedMastery`.
  - `features/estudios/mastery.ts` (nuevo, `server-only`): `loadMasteries(supabase, topics)`. Con 4 consultas en paralelo (tipos con estado, última tanda terminada de cada tipo, contenidos y boletines de esos temas), devuelve un `Map<topicId, { value, auto, computed, breakdown }>`.
  - `queries.ts`:
    - `loadStudyBase` y `getSubjectDetail` sustituyen `topic.mastery` por el efectivo y añaden `masteryAuto`, `masteryComputed` y `masteryBreakdown`. Así todo lo que ya lee `mastery` sigue funcionando.
    - `getNextExam`, `getPriorityTopics` y `getExamsView` usan `examTopics`.
    - El examen viaja con `topicIds` resueltos.
  - `features/objetivos/queries.ts`: `subject_mastery` usa `loadMasteries`.
  - `actions.ts`:
    - `setMastery` pone `mastery_manual = true`.
    - Acción nueva `resetMastery(topicId)`.
    - `saveExam` lee `topic_ids` con `list()` y comprueba que todos son de la asignatura con `invalid(...)`.
  - `plan.ts`: `rescheduleOverdueTasks` lee también `topic_id` de las tareas y `topic_ids` de los exámenes.
  - `features/mcp/tools.ts`: los cambios de 2.1 y 2.2 en `crear_examen`, `estudios`, `asignatura` y `actualizar_dominio_tema`.
- **Frontend:**
  - `ExamFields` incluye un componente cliente `ExamTopicsPicker`: pastillas de selección múltiple filtradas por la asignatura elegida. Recibe los temas de todas las asignaturas, `{ id, subject_id, title }[]`.
  - `ExamRow` enseña los temas.
  - `MasteryPicker` enseña «auto» o «a mano», el desglose y el botón «Volver a automático».
  - `exercise-types.tsx` pierde el aviso de dominio sugerido.
  - No hay pantallas nuevas.
- **Shared:** `temas: z.array(id).optional()` en `crear_examen` (se guarda en `topic_ids`); `mastery: z.number().int().min(0).max(5).nullable()` en `actualizar_dominio_tema`.
- **Alternativas descartadas:**
  - *Guardar el dominio calculado en `topics.mastery` y recalcularlo en cada escritura*: hay muchas rutas de escritura (acciones de la app y del MCP, `setFlag`, `answerPracticeItem`, estado de boletines…), y es fácil olvidar una.
  - *Triggers de Postgres que lo recalculen*: la fórmula quedaría en SQL, sin tests unit, y duplicada para el desglose.
  - *Dominio siempre automático*: el usuario quiere poder fijarlo (estudio en papel que no deja señales).

## 6. Cambios en datos y API
- **Base de datos:** migración `supabase/migrations/20261206000000_temas_examen_dominio_auto.sql`:
  - `alter table public.topics add column mastery_manual boolean not null default false`. `mastery` sigue siendo el valor manual y solo cuenta si `mastery_manual`.
  - Datos existentes: ver DP-2.
  - Temas del examen: ver DP-1. Con la opción recomendada, `alter table public.exams add column topic_ids uuid[] not null default '{}'`.
  - Reflejarlo en `src/lib/types.ts` (`Topic.mastery_manual`, `Exam.topic_ids`).
- **API (MCP):**
  - `crear_examen`: nuevo `temas?: uuid[]`.
  - `actualizar_dominio_tema`: `mastery` admite `null`.
  - `asignatura` y `estudios`: campos nuevos en la salida.
  - Todo es compatible: los chats viejos que no mandan `temas` siguen funcionando.
- No hay rutas HTTP nuevas.

## 7. Choques con la app actual
- **`topics.mastery` lo leen muchos sitios:** `queries.ts` (`masteryPct`, `priorityScore`, `getExamsView`), Hoy (`page.tsx:186`), la ficha (`asignatura/[id]/page.tsx:51`, `topicStatus`), objetivos (`objetivos/queries.ts:34`, que lee la tabla directamente) y MCP (`tools.ts:100`).
  - Se resuelve sustituyendo el valor en el origen: `loadStudyBase`, `getSubjectDetail` y objetivos.
  - Riesgo: una lectura directa de `topics.mastery` que se quede sin cambiar. Se mitiga buscando `mastery` en todo el código y con el CA-5.
- **`suggestedMastery`** y su botón «Aplicar» (`exercise-types.tsx:29-63`) desaparecen. Su test en `logic.test.ts` se cambia por los de `computeMastery`.
- **`rescheduleOverdue`** cambia de firma. Hay que actualizar sus tests en `logic.test.ts`.
- **`ExamFields`** se usa en tres sitios (`AddExamSheet` con y sin asignatura fija, y `ExamRow` › Editar). Ahora necesita los temas: hay que pasarlos desde `getExamsView` y `getSubjectDetail`.
- **Caché de pantallas:** el dominio calculado cambia con acciones que ya llaman a `mutate()`, así que `SCREEN_TAG` lo invalida. Las tandas guardan con `refreshRoute: false` y `useRefreshOnLeave`: el dominio nuevo se verá al salir de la tanda, que es lo esperado.
- **`study_tasks` sin tema:** siguen la regla de siempre (D-025 no cambia).
- **Backlog #4** (las FK no pasan por RLS): con `topic_ids uuid[]` no hay FK, y los ids se filtran al leer contra los temas visibles del usuario, así que no amplía el problema.
- **`tests/support/tables.ts`:** con la DP-1 recomendada no hay tabla nueva. Si se elige la tabla `exam_topics`, hay que añadir su fila mínima.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Las 4 consultas de señales hacen más lentas Estudios y Hoy | media | bajo | Van en paralelo dentro de `loadStudyBase` (con `cache()`), solo traen las columnas necesarias, y las pantallas ya se precargan con `screenCache()` |
| La fórmula da números que no convencen (p. ej., un tema con todo leído pero sin tandas se queda en 2) | media | medio | El desglose se ve en la ficha, siempre se puede fijar a mano, y los pesos son constantes fáciles de ajustar (DP-3) |
| Al migrar, algunos temas bajan de dominio sin que el usuario lo espere | media | medio | DP-2: solo pasan a automático los temas con señales |
| Queda alguna lectura directa de `topics.mastery` | baja | medio | CA-5 y búsqueda de `mastery` en el código en la revisión |
| Ids de temas borrados se quedan en `exams.topic_ids` | alta | bajo | Se ignoran al leer (CA-15); no se limpian |

## 9. Requiere diseño
**No:** no hay pantallas nuevas. Son pastillas en un formulario que ya existe (`ChoicePills` con `multiple`, que ya existe; el selector solo añade el filtro por asignatura), una línea más en la fila del examen, y un texto y un botón en el desplegable de dominio, todo con las primitivas actuales.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 8/10 | Los consejos y prioridades dejan de estar mal con los parciales, y el dominio deja de quedarse viejo |
| Impacto en el objetivo del proyecto | 8/10 | Estudios es el módulo central; todo el plan depende de estos dos datos |
| Urgencia / desbloquea otras | 7/10 | Base de las mejoras 2, 3 y 8 (tiempo real, repaso y «Toca practicar») |
| **Importancia** (media) | **7,7/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **6/10** | Una migración pequeña, lógica pura y cambios en lecturas existentes; ~7 tareas |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **7,1** | |

## 11. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Dónde se guardan los temas de un examen? | (a) columna `exams.topic_ids uuid[]`; (b) tabla `exam_topics` con FK y cascada al borrar el tema | (a): un campo, sin tabla, sin RLS nueva, y los ids viejos se ignoran al leer (media) || (a) · D-028 |
| DP-2 | ¿Qué pasa con el dominio de los temas que ya existen? | (a) todos a automático; (b) todos a mano (nada cambia hasta pulsar «Volver a automático»); (c) a automático los que tienen alguna señal, y a mano los que no tienen ninguna y tienen dominio mayor que 0 | (c): se aprovecha el cálculo donde hay datos y no se pierde lo que pusiste a mano por haber estudiado en papel (alta) || (c) · D-030 |
| DP-3 | Pesos de las señales | (a) tipos 3, tandas 3, contenidos 2, boletines 2; (b) todos iguales | (a): practicar dice más del dominio que leer o marcar (media) || (a) · D-029 |
| DP-4 | Un tipo sin ninguna tanda terminada, ¿cómo cuenta en «nota de las tandas»? | (a) como 0; (b) no cuenta | (a): si no, con una sola tanda buena de un tipo, el tema parecería dominado (media) || (a) · D-029 |
| DP-5 | Si se marca un tema a mano y luego sus señales llegan a ese mismo valor, ¿vuelve solo a automático? | (a) no, solo con el botón; (b) sí | (a): más predecible (alta) || (a) · D-029 |
