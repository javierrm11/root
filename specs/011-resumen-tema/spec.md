# Spec 011 — Resumen del tema, escrito por Claude

> Estado: aprobada (revisor: aprobada en la 3.ª ronda) · Fecha: 2026-12-05 · Backlog: #14 · Rama: `feat/011-resumen-tema`

## 1. Resumen
Cada tema de una asignatura tendrá una pestaña **«Resumen»** al lado de «Contenidos», siempre visible. El resumen lo escribe **solo Claude** por MCP: sobre todo teoría, con ejemplos prácticos si se piden y con imágenes (recortes de los PDF del tema o dibujos suyos, como en las guías). En la app solo se lee. Para crearlo, ampliarlo o rehacerlo, se usa «Pedir a Claude», y Claude lee antes el resumen que haya. Es para el dueño y su pareja, cada uno con sus datos. Ahora, porque `topics.summary` está ahí sin nadie que lo rellene desde que se quitó Gemini (D-022) y el método de estudio con Claude ya tiene guías y tandas, pero no un resumen de la teoría.

## 2. Idea detallada

### 2.1 La pestaña «Resumen»
- En la ficha de la asignatura, cada tema (`TopicPanel`) tiene estas pestañas, en este orden: **Archivos · Tipos · Contenidos · Resumen**.
  - «Tipos de ejercicio» pasa a llamarse **«Tipos»**, porque con cuatro pestañas no caben en la tarjeta del iPhone (ver DP-14). Por debajo de `md`, el hueco entre pestañas pasa de 20 a 16 px.
  - La pestaña que se abre por defecto sigue siendo «Tipos» (DP-13).
- **Sin resumen** (`topics.summary` vacío o nulo):
  - Texto: «Aún no hay resumen de este tema. Claude lo escribe leyendo la teoría y los boletines del tema, con ejemplos e imágenes si se los pides. Luego puedes pedirle que lo amplíe o lo rehaga.»
  - Si el tema no tiene ningún archivo, debajo sale: «Sube antes la teoría en Archivos: es de donde lo saca Claude.» El botón sigue disponible.
  - Botón **«Pedir a Claude»** (`AskClaude`, `kind = "summary"`).
- **Con resumen:**
  - Arriba, en una línea: «Actualizado el 5 dic» (fecha de `summary_at` en `Europe/Madrid`, con `formatShortDay`). A la derecha, el botón **«Pedir cambios a Claude»** (el mismo `AskClaude`). Si `summary_at` es nulo, solo sale el botón.
  - Debajo, el resumen con `<Markdown>` (GFM, KaTeX y figuras `figura:<id>`).
  - No hay botones de editar ni de borrar.
- Una figura que falta (borrada o de otro usuario) se ve como su descripción entre corchetes, igual que en las guías (spec 004).
- **Imágenes por enlace externo** (`![x](https://…)`): el resumen usa el mismo `<Markdown>` que las guías, que las pinta (`defaultUrlTransform`). No se bloquean en esta spec (DP-17). El mensaje de «Pedir a Claude» le dice a Claude que use solo `figura:<id>`. No hay riesgo de XSS: `<Markdown>` no usa `rehype-raw`, así que el HTML del texto no se interpreta.

### 2.2 «Pedir a Claude» para el resumen
- Formulario (`ASK_FIELDS.summary`):

  | Campo | Etiqueta | Opciones (por defecto en negrita) | Cuándo sale |
  |---|---|---|---|
  | `modo` | Qué hacer con el resumen actual | **Ampliarlo** (`ampliar`) · Rehacerlo desde cero (`rehacer`) | Solo si el tema ya tiene resumen |
  | `extension` | Extensión | Corto (`corto`) · **Normal** (`normal`) · Completo (`completo`) | Siempre |
  | `practicos` | Ejemplos prácticos | Sin ejemplos (`no`) · **Alguno donde ayude** (`algunos`) · Uno por apartado (`muchos`) | Siempre |
  | `figuras` | Figuras | **Con figuras si hacen falta** (`si`) · Sin figuras (`no`) | Siempre |
  | `fuentes` | Qué leer | **Teoría y boletines** (`todo`) · Solo la teoría (`teoria`) | Siempre |

  Más el texto libre «Algo más (opcional)», como en el resto (p. ej. «solo el apartado 3» o «usa el PDF de apuntes de clase»).
  - El campo de ejemplos se llama `practicos`, no `ejemplos`: `describeRequest` trata `ejemplos` como un número (el de la guía, `plural(Number(value), "ejemplo")`) y con `no`/`algunos`/`muchos` daría «NaN ejemplos». Con otro nombre, esa rama solo la usa la guía y no hay que tocarla.
- **Frase exacta de cada opción** en el mensaje (texto literal, con su punto final; los tests la comprueban tal cual):

  | Campo | Valor | Frase |
  |---|---|---|
  | `modo` | `ampliar` | «Amplía el resumen que hay: conserva lo que vale y añade lo que falte.» |
  | `modo` | `rehacer` | «Hazlo de nuevo desde cero.» |
  | `extension` | `corto` | «Corto: solo lo esencial.» |
  | `extension` | `normal` | «De extensión normal: todos los apartados, sin relleno.» |
  | `extension` | `completo` | «Completo: todo el temario, con detalle.» |
  | `practicos` | `no` | «Sin ejemplos prácticos.» |
  | `practicos` | `algunos` | «Con algún ejemplo práctico corto donde ayude.» |
  | `practicos` | `muchos` | «Con un ejemplo práctico resuelto en cada apartado.» |
  | `fuentes` | `todo` | «Lee la teoría y los boletines del tema con leer_archivo.» |
  | `fuentes` | `teoria` | «Lee solo la teoría del tema con leer_archivo.» |
  | `figuras` | `si` | «Si una figura ayuda (esquema, gráfica, tabla…), ponla: recórtala de los PDF del tema con ver_pagina y guardar_figura_recorte, o dibújala con guardar_figura_dibujo, en los dos casos con topic_id X, y pega el texto que te devuelva.» |
  | `figuras` | `no` | (nada) |

  Se definen como mapas en `ask.ts` (como `LEVEL` y `DIFFICULTY`), no hace falta exportarlos.
- **El mensaje** (`buildPrompt("summary", …)`) va en este orden, separado por espacios:
  1. «Con root: hazme un resumen para estudiar del tema «T» de S (topic_id X).»
  2. «Mira antes con ver_resumen_tema lo que hay: el resumen actual, sus figuras y los archivos del tema.»
  3. Solo si `context.hasSummary`: la frase de `modo`. Sin resumen, `modo` no se usa.
  4. La frase de `fuentes`.
  5. «Sobre todo teoría.» + la frase de `extension` + la frase de `practicos` + «En Markdown, con un título por apartado y las fórmulas en LaTeX ($…$).»
  6. «Usa solo imágenes figura:<id> que te devuelvan las herramientas, nunca enlaces de internet.»
  7. «Guárdalo con guardar_resumen_tema: sustituye al anterior, así que manda el texto completo.»
  8. La frase de `figuras`.
  9. Si hay texto libre: «Además: …».
- **«Usados antes»:** las peticiones de resumen se guardan en `claude_requests` con `kind = 'summary'`. Son las 10 últimas, como las de tipos, guías y tandas (DP-7).
  - **`modo` no se guarda ni se enseña.** Depende de si el tema tiene ya resumen, y una petición guardada se puede usar en otro tema. Por eso los campos con `onlyIf` se quitan antes de guardar y de comparar (`savedValues(kind, values)` = `cleanValues` sin esos campos; lo usa `saveRequest` para las dos cosas). `describeRequest` los salta. Al usar una petición guardada, `modo` se queda como esté en el formulario.
  - En `describeRequest`, la extensión sale siempre, como la modalidad de las tandas; el resto, solo si no es el valor por defecto. Ejemplos: «Normal» (todo por defecto) y «Completo · Uno por apartado · lo del apartado 3».

### 2.3 Claude (MCP)
- **`ver_resumen_tema`** (nueva, solo lectura). Entrada: `{ topic_id }`. Devuelve:
  - `tema`, `asignatura`;
  - `resumen` (el Markdown actual o `null`) y `actualizado` (`summary_at` o `null`);
  - `figuras`: las figuras colgadas del tema, cada una con `id`, `descripcion`, `markdown` (el texto para pegar) y `en_el_resumen` (true si el resumen actual la cita);
  - `archivos`: los archivos del tema, con `id`, `nombre`, `tipo`, `estado` y `leido` (para `leer_archivo` y `ver_pagina`);
  - `contenidos`: los títulos de la checklist del tema.
  - Si el tema no existe o es de otro usuario: `{ error: "Tema no encontrado" }`.
- **`guardar_resumen_tema`** (nueva). Entrada: `{ topic_id, resumen }`, con `resumen` en Markdown, de 1 a 50 000 caracteres tras quitar los espacios de los extremos (DP-12).
  - Sustituye el resumen y pone `summary_at = now()`. No hay modo «añadir»: para ampliar, Claude manda el texto completo (DP-6).
  - Avisa al móvil con `notify`, de tipo «claude»:
    - título: «Claude ha resumido «T»» si no había resumen, o «Claude ha actualizado el resumen de «T»» si lo había;
    - cuerpo: «Ya lo tienes en la pestaña Resumen del tema.»;
    - url: `/estudios/asignatura/<subject_id>?tema=<topic_id>&apartado=resumen` (ver 2.5).
  - Devuelve `{ mensaje: "Resumen guardado y avisado al móvil." }`. Si el texto cita figuras `figura:<id>` que no existen para ese usuario, lo guarda igual y añade `aviso: "Estas figuras no existen y saldrán como texto: <ids>. Guárdalas con guardar_figura_recorte o guardar_figura_dibujo (con topic_id) y vuelve a guardar el resumen."` (DP-10).
  - Errores (no guarda ni avisa): tema inexistente o ajeno («Tema no encontrado»); texto vacío o de más de 50 000 caracteres. Lo rechaza el esquema zod de la herramienta y también la acción (`SummaryInput`), con «El resumen está vacío» o «El resumen es demasiado largo (máx. 50 000 caracteres)».
  - Las referencias `figura:` que no son un uuid se ignoran: no se buscan ni salen en el `aviso` (ver 2.4).
- **Figuras colgadas del tema.** `guardar_figura_recorte` y `guardar_figura_dibujo` aceptan **o** `exercise_type_id` **o** `topic_id` (los dos opcionales en el esquema; exactamente uno, comprobado en `figures.ts`).
  - Sin ninguno o con los dos: «Indica exercise_type_id o topic_id (uno de los dos)». Esta comprobación va **lo primero**, antes de buscar el dueño, de cargar la página (`loadPage`), de descargar el PDF o de dibujar el SVG. Con un tema ajeno o inexistente: «Tema no encontrado».
  - El resto es igual que en la spec 004: PNG en `{user_id}/figuras/`, fila en `study_figures` y se devuelve `![desc](figura:<id>)`.
  - `ver_pagina` no cambia.
  - Las descripciones de las herramientas dicen que el `topic_id` es para el resumen del tema.
- **`asignatura`:** por tema deja de devolver el texto `resumen` y devuelve `tiene_resumen` (true/false) y `resumen_actualizado` (`summary_at` o `null`). Su descripción dice: «el resumen se lee con ver_resumen_tema» (DP-5).
- **`resumen_de_hoy`** (y cualquier salida que use `loadStudyBase`) deja de llevar el texto de los resúmenes (ver 2.6).

### 2.4 Qué figuras se ven en el resumen
- La pantalla resuelve las figuras que **cita** el resumen de cada tema (los ids de `figura:<id>`), sean del tema o de un tipo de ejercicio, siempre que sean del usuario (RLS). Así Claude puede reutilizar una figura de una guía (DP-9).
- Las que no existen o son de otro usuario salen como texto.
- **Solo se buscan ids con forma de uuid** (`figureIds` descarta lo demás y quita los repetidos). Un `figura:abc` en el texto no llega nunca a la base de datos: si llegara, `.in("id", ["abc"])` sobre una columna uuid daría un error de Postgres, `must()` lo lanzaría y se caerían la ficha entera de la asignatura y `guardar_resumen_tema`. En pantalla sale como «[descripción]», como cualquier figura que falta.

### 2.5 Abrir el resumen desde el aviso
- `/estudios/asignatura/<id>?tema=<topic_id>&apartado=resumen` abre la ficha con ese tema elegido y su pestaña «Resumen» abierta (DP-11).
- `tema` sin `apartado` elige el tema y deja abierta la pestaña por defecto («Tipos»).
- Un `tema` que no es de la asignatura, o un `apartado` desconocido, se ignoran: la ficha se abre como siempre (el primer tema con prioridad), sin error.

### 2.6 Resúmenes viejos y lecturas
- Los resúmenes que dejó Gemini se **conservan y se enseñan** tal cual (D-022: «los datos ya generados se conservan, sin migración»). Claude los lee con `ver_resumen_tema` y los amplía o rehace cuando se le pida (DP-2).
- `loadStudyBase` (Hoy, Estudios, `resumen_de_hoy`, `estudios`) deja de leer `summary`: pide las columnas de `topics` sin `summary`. Solo la ficha de la asignatura (`getSubjectDetail`) y `ver_resumen_tema` leen el texto.

### 2.7 Borrado
- Al borrar un **tema** o una **asignatura** se borran también los archivos de Storage de las figuras colgadas de sus temas (además de las de sus tipos, como ya pasa); las filas caen en cascada.
- Al borrar un **tipo de ejercicio** no se tocan las figuras del tema.
- Rehacer el resumen **no** borra las figuras que deja de citar: siguen listadas en `ver_resumen_tema` con `en_el_resumen: false` para reutilizarlas, y se borran con el tema (DP-8).

## 3. Criterios de aceptación

| Id | Dado | Cuando | Entonces | Nivel de test |
|----|------|--------|----------|---------------|
| CA-1 | el contexto de un tema sin resumen (`hasSummary: false`) y los valores por defecto | se llama a `buildPrompt("summary", ctx)` | empieza por «Con root:» y contiene `topic_id T`, `ver_resumen_tema`, `guardar_resumen_tema`, «Lee la teoría y los boletines del tema con leer_archivo.», «De extensión normal: todos los apartados, sin relleno.», «Con algún ejemplo práctico corto donde ayude.» y la frase de `figuras: si` (con `ver_pagina`, `guardar_figura_recorte`, `guardar_figura_dibujo` y `topic_id T`); no contiene «Amplía el resumen que hay», «Hazlo de nuevo desde cero.» ni `undefined` (aunque `values` traiga `modo: rehacer`) | unit |
| CA-2 | el contexto de un tema con resumen (`hasSummary: true`) | se llama a `buildPrompt("summary", …)` (1) con `modo: ampliar`; (2) con `modo: rehacer`; (3) con `figuras: no`, `fuentes: teoria`, `extension: corto`, `practicos: no` y texto libre «solo el 3»; (4) con `extension: completo` y `practicos: muchos` | (1) contiene «Amplía el resumen que hay: conserva lo que vale y añade lo que falte.»; (2) contiene «Hazlo de nuevo desde cero.»; (3) contiene «Lee solo la teoría del tema con leer_archivo.», «Corto: solo lo esencial.», «Sin ejemplos prácticos.» y «Además: solo el 3», y no contiene `ver_pagina`; (4) contiene «Completo: todo el temario, con detalle.» y «Con un ejemplo práctico resuelto en cada apartado.» | unit |
| CA-3 | `ASK_FIELDS.summary` | se llama a `cleanValues("summary", { extension: "xx", otra: "y" })`, a `savedValues("summary", { modo: "rehacer" })`, a `describeRequest` y a `visibleFields("summary", ctx)` con y sin `hasSummary` | `cleanValues` devuelve exactamente `modo, extension, practicos, figuras, fuentes`, con `extension: "normal"`; `savedValues` no trae `modo`; `describeRequest("summary", {}, "")` es «Normal»; `describeRequest("summary", { extension: "completo", practicos: "muchos", modo: "rehacer" }, "lo del apartado 3")` es exactamente «Completo · Uno por apartado · lo del apartado 3» (sin «NaN» ni «Rehacerlo»); `visibleFields` incluye `modo` solo con `hasSummary: true`; el test de la guía (`describeRequest` con `ejemplos`) sigue igual | unit |
| CA-4 | el Markdown `![a](figura:<uuid1>) texto ![b](figura:<uuid2>) ![a otra vez](figura:<uuid1>) ![d](figura:no-es-uuid) ![c](http://x/y.png)` y los esquemas MCP | se llama a `figureIds(md)` y se validan entradas de `guardar_resumen_tema` | `figureIds` devuelve exactamente `[uuid1, uuid2]`: el repetido sale una vez, y `no-es-uuid` y el enlace externo se ignoran; el esquema rechaza `resumen` vacío o de solo espacios, de 50 001 caracteres o con `topic_id` que no es uuid, y acepta 50 000; todas las herramientas citadas por el mensaje de CA-1 existen en `MCP_TOOLS` | unit |
| CA-5 | un tema propio sin resumen | se llama a `guardar_resumen_tema` con el texto «uno» y luego con «dos» | tras la primera, `topics.summary` es «uno», `summary_at` no es nulo y hay un aviso `kind = "claude"` con el título «Claude ha resumido «T»» y url `/estudios/asignatura/<s>?tema=<t>&apartado=resumen`; tras la segunda, `summary` es «dos», `summary_at` es mayor o igual que el anterior y el aviso nuevo dice «Claude ha actualizado el resumen de «T»» | integ |
| CA-6 | un tema del usuario A | B llama a `guardar_resumen_tema` y a `ver_resumen_tema` con ese `topic_id` | las dos devuelven «Tema no encontrado»; el resumen de A no cambia y no se crea ningún aviso | integ |
| CA-7 | un tema con resumen que cita una de sus dos figuras de tema, un archivo de teoría y dos contenidos | se llama a `ver_resumen_tema` | devuelve `resumen`, `actualizado`, las dos figuras con su `markdown` y `en_el_resumen` true y false, el archivo con su id y `leido`, y los dos contenidos; en un tema sin resumen, `resumen` y `actualizado` son `null` | integ |
| CA-8 | un tema propio | se guarda un resumen que cita una figura existente del usuario y un uuid que no existe | se guarda, y la respuesta trae `aviso` con solo el uuid inexistente | integ |
| CA-9 | un tema propio con un PDF | se llama a `guardar_figura_recorte` y a `guardar_figura_dibujo` con `topic_id`; luego con los dos ids, sin ninguno, con el `topic_id` de otro usuario, y `guardar_figura_recorte` sin ningún id y con un `file_id` que no existe | las dos primeras crean un PNG en `<userId>/figuras/` y una fila con `topic_id` y `exercise_type_id` nulo, y devuelven `![desc](figura:<id>)`; las otras fallan con «Indica exercise_type_id o topic_id (uno de los dos)» o «Tema no encontrado», sin fila ni archivo nuevos. La última falla con «Indica exercise_type_id o topic_id…» y no con «Archivo no encontrado»: la comprobación va antes de cargar la página | integ |
| CA-10 | la migración aplicada | se inserta directamente en `study_figures` una fila solo con `exercise_type_id`, otra solo con `topic_id`, otra con los dos y otra sin ninguno | las dos primeras se aceptan; las dos últimas las rechaza la base de datos | integ |
| CA-11 | una asignatura con dos temas; el primero con una figura de tema y una de un tipo, y el segundo con una figura de tema | se borra el tipo, luego el primer tema y luego la asignatura | al borrar el tipo solo desaparece su archivo; al borrar el tema, el de su figura de tema; al borrar la asignatura no queda ningún archivo en `<userId>/figuras/` | integ |
| CA-12 | un tema con un resumen que contiene el texto «MARCA-011» y examen próximo (sale en «Toca estudiar») | se llaman `asignatura` y `resumen_de_hoy` | `asignatura` trae `tiene_resumen: true` y `resumen_actualizado`, y ninguna de las dos salidas (en JSON) contiene «MARCA-011» | integ |
| CA-13 | el usuario A | llama a `saveRequest("summary", { extension: "completo", modo: "ampliar" }, "")` y luego a `saveRequest("summary", { extension: "completo", modo: "rehacer" }, "")`; y se inserta a mano una fila con `kind = 'otra'` | queda una sola fila con `kind = 'summary'`, cuyas `options` no tienen `modo` (la segunda llamada solo actualiza `used_at`); la inserción con `'otra'` la rechaza la base de datos | integ |
| CA-14 | un tema de A cuyo resumen cita una figura de tema de A, una figura de un tipo de A, una figura de B y `figura:no-es-uuid` | se llama a `getSubjectDetail` como A, y a `guardar_resumen_tema` con ese texto | `getSubjectDetail` no falla y su mapa de figuras trae URL firmada para las dos de A, y no la de B; `guardar_resumen_tema` guarda, y su `aviso` trae solo el uuid de B (para A no existe) | integ |
| CA-15 | un tema sin resumen y sin archivos (sembrado) | se abre la ficha en el móvil y se pulsa la pestaña «Resumen» | la pestaña está justo después de «Contenidos»; sale el texto de «Aún no hay resumen…» y «Sube antes la teoría en Archivos…»; «Pedir a Claude» abre la hoja con Extensión, Ejemplos prácticos, Figuras y Qué leer, sin «Qué hacer con el resumen actual»; «Ver el mensaje» contiene el id del tema y `guardar_resumen_tema` | e2e |
| CA-16 | un tema con resumen (un `## Título`, la fórmula `$x^2$`, una figura de tema que existe y una que no) y `summary_at` del 3 dic; y otro tema con resumen y `summary_at` nulo | se abre la pestaña «Resumen» de cada uno | el primero enseña «Actualizado el 3 dic», el título, la fórmula renderizada con KaTeX, la imagen con su descripción como texto alternativo (`naturalWidth` > 0), la otra figura como «[descripción]», y «Pedir cambios a Claude», cuya hoja incluye «Qué hacer con el resumen actual»; el segundo enseña su texto sin la línea «Actualizado»; en ninguno hay botón de editar ni de borrar | e2e |
| CA-17 | la ficha de una asignatura en el proyecto `movil` (iPhone 15) | se mira la barra de pestañas de un tema | las pestañas son «Archivos», «Tipos», «Contenidos» y «Resumen», en ese orden, y caben sin desplazamiento: el `scrollWidth` de su `tablist` no es mayor que su `clientWidth` | e2e |
| CA-18 | una asignatura con los temas A y B, y B con resumen | se abre `/estudios/asignatura/<id>?tema=<B>&apartado=resumen`, y luego la misma ficha con `?tema=<uuid de otra asignatura>&apartado=nada` | en la primera, el tema B está elegido y su pestaña «Resumen» tiene `aria-selected="true"` con el texto visible; en la segunda, la ficha se abre como sin parámetros, sin error | e2e |

## 4. Fuera de alcance
- Escribir, editar o borrar el resumen a mano desde la app (decisión del usuario: solo lo escribe Claude).
- Historial o versiones del resumen, y comparar el nuevo con el anterior.
- Más de un resumen por tema, resúmenes de la asignatura entera o de un archivo suelto.
- Fotos subidas por el usuario dentro del resumen, y que Claude guarde imágenes desde un enlace externo o subidas en bruto desde el chat. Si el Markdown trae un `![x](https://…)`, se pinta igual que en las guías: no se bloquea (DP-17).
- Cargar el resumen solo al abrir su pestaña (DP-16).
- Generar el resumen sin Claude (en el servidor o con otra IA), o enviarlo solo a claude.ai (D-021).
- Que el resumen cuente para el dominio del tema (D-029 no cambia), salga en Hoy, en el plan o en el calendario, o tenga buscador.
- Exportar el resumen a PDF, imprimirlo o compartirlo.
- Borrar las figuras que el resumen deja de citar al rehacerlo (DP-8).
- Marcar de forma distinta los resúmenes viejos de Gemini (DP-2).
- Cambiar `figureUrls` de las guías y las tandas, o el resto de la spec 004.
- Usar `settings.ai.resumen` (resto de Gemini): sigue sin uso.

## 5. Cómo se implementaría
- **Enfoque:**
  - El resumen sigue en `topics.summary` y `topics.summary_at`, que ya existen.
  - Las figuras se pueden colgar de un tema: `study_figures.topic_id` como alternativa a `exercise_type_id`.
  - Dos herramientas MCP nuevas (leer y guardar) con el mismo patrón que `guardar_guia`.
  - Un `AskKind` nuevo, `"summary"`.
  - En la pantalla: la pestaña siempre visible, más un mapa de figuras citadas.
- **Backend:**
  - `features/estudios/figure-input.ts` (puro): `figureIds(markdown)` devuelve los ids de `figura:<id>` que **tienen forma de uuid** (`/figura:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi`, tal como vienen escritos, sin cambiar mayúsculas: `<Markdown>` busca la figura con el id literal y Postgres compara uuid sin distinguir mayúsculas), **sin repetidos** y en orden de aparición. Todo lo que busca figuras por id en la base de datos (`figureUrlsById`, el `aviso` de `guardar_resumen_tema` y `en_el_resumen`) pasa por aquí, así que nunca se manda a Postgres un id que no es uuid. `figureId` (el de `<Markdown>`) no cambia: un `figura:abc` acaba sin URL y sale como texto.
    - Las comparaciones de ids de figura no distinguen mayúsculas: quitar repetidos en `figureIds`, el mapa de `figureUrlsById` (indexado por el id tal como se cita), las «citadas menos encontradas» del `aviso` y `en_el_resumen` comparan con `toLowerCase()` en los dos lados.
  - `features/estudios/figures.ts`:
    - `saveFigure`, `saveCrop` y `saveDrawing` reciben el dueño como `{ exerciseTypeId?, topicId? }`, y lo resuelven en este orden, antes de `loadPage`, de descargar nada o de dibujar el SVG:
      1. que venga exactamente uno; si no, «Indica exercise_type_id o topic_id (uno de los dos)»;
      2. que exista con una lectura (RLS); si no, «Tipo de ejercicio no encontrado» o «Tema no encontrado».

      Hoy `saveCrop` llama a `loadPage` antes de comprobar el tipo (dentro de `saveFigure`): se cambia el orden.
    - `figurePaths("topic" | "subject")` suma a lo de ahora las figuras con `topic_id` del tema o de los temas de la asignatura (una consulta más; `topics!inner(subject_id)` por la FK directa).
    - `figureUrlsById(supabase, ids)` firma las figuras de una lista de ids (RLS filtra las ajenas).
    - `topicFigures(supabase, topicId)` lista las figuras del tema para `ver_resumen_tema`.
  - `features/estudios/actions.ts`: `saveTopicSummary(topicId, summary)`. `mutate()` solo devuelve `{ error? } | void` (`lib/actions.ts`), así que lo que necesita el aviso se saca con variables de fuera, como hace `createPractice`:
    ```ts
    export async function saveTopicSummary(topicId: string, summary: string) {
      let topic = null as { title: string; subject_id: string; hadSummary: boolean } | null;
      const result = await mutate(async ({ supabase }) => {
        const input = SummaryInput.safeParse(summary);           // trim, 1–50 000
        if (!input.success) return invalid(/* «El resumen está vacío» o «…demasiado largo (máx. 50 000 caracteres)» */);
        const { data: before } = await supabase.from("topics").select("title, subject_id, summary").eq("id", topicId).maybeSingle();
        if (!before) return invalid("Tema no encontrado");
        topic = { title: before.title, subject_id: before.subject_id, hadSummary: Boolean(before.summary?.trim()) };
        return supabase.from("topics").update({ summary: input.data, summary_at: new Date().toISOString() }).eq("id", topicId);
      });
      return result ?? { topic: topic! };
    }
    ```
    - Valida con `SummaryInput` también aquí, no solo en el esquema MCP: la acción puede llamarse desde otro sitio.
    - `guardar_resumen_tema` llama a la acción. Con `topic`, monta el aviso (con `hadSummary` elige el título) y el `aviso` de figuras: `figureIds(texto)` menos los ids que devuelve `study_figures … .in("id", ids)`; si la lista está vacía, no consulta.
    - `deleteTopic` y `deleteSubject` no cambian: ya llaman a `figurePaths`.
  - `features/estudios/summary.ts` (nuevo, `server-only`): `loadTopicSummary(supabase, topicId)` para `ver_resumen_tema`, con tema, asignatura, resumen, figuras, archivos y contenidos. Para los archivos usa `FILE_COLUMNS`, que se **exporta** desde `queries.ts` (hoy es una constante local) para no leer `content_md`.
  - `features/estudios/queries.ts`:
    - `loadStudyBase` lee `topics` con una lista de columnas sin `summary` ni `summary_at` (tipo `TopicBase = Omit<Topic, "summary" | "summary_at">`; `withMastery` ya es genérico);
    - `getSubjectDetail` añade `summaryFigures: Record<id, url>`, con `figureIds` de todos los resúmenes de la asignatura y `figureUrlsById`.
  - `features/mcp/tools.ts`:
    - `ver_resumen_tema` y `guardar_resumen_tema` (aviso con `notify`, como `guardar_guia`);
    - `exercise_type_id` pasa a opcional y se añade `topic_id` opcional en `guardar_figura_recorte` y `guardar_figura_dibujo`. La regla «uno de los dos» se comprueba en `figures.ts`, no con `.refine` del objeto, porque `tests/unit/schemas.test.ts` exige que `input` sea un `z.ZodObject`;
    - `asignatura` cambia `resumen` por `tiene_resumen` y `resumen_actualizado`.
- **Frontend:**
  - `features/estudios/ask.ts`:
    - `AskKind` y `SAVED_KINDS` añaden `"summary"`;
    - `AskContext` gana `hasSummary?: boolean`;
    - `AskField` gana `onlyIf?: "hasSummary"`, y `visibleFields(kind, context)` filtra los campos;
    - `ASK_FIELDS.summary` (con `practicos`, no `ejemplos`), los mapas de frases y el texto de `buildPrompt` de 2.2;
    - `describeRequest`: `extension` siempre visible y los campos con `onlyIf` se saltan;
    - `savedValues(kind, values)`, que es `cleanValues` sin los campos con `onlyIf`.
  - `features/estudios/ask-actions.ts`: `saveRequest` usa `savedValues` para guardar y para comparar con las guardadas.
  - `components/ask-claude.tsx`: pinta `visibleFields(kind, context)` en vez de `ASK_FIELDS[kind]`. Al elegir un «Usado antes», mezcla sus `options` con los valores actuales, así que `modo` se queda como esté.
  - `lib/types.ts`: `ClaudeRequest.kind` admite `"summary"`.
  - `components/topic-item.tsx`:
    - `TopicPanel` recibe `figures` (el mapa de la asignatura) y `defaultTab`;
    - la pestaña «Resumen» va siempre, al final;
    - componente `TopicSummary` (server) con el estado vacío o la fecha, el botón y `<Markdown figures>`;
    - «Tipos de ejercicio» pasa a «Tipos»;
    - `components/ui/tabs.tsx`: `underline` con `gap-4 md:gap-5`. Si aun así no pasa CA-17, el texto de las pestañas `underline` baja a 13 px por debajo de `md`.
  - `app/(app)/estudios/asignatura/[id]/page.tsx`: `Subject` lee también `searchParams` (`tema`, `apartado`) y pasa los strings a `SubjectView`, siguiendo el patrón de `CalendarView`. `SubjectView` usa `tema` (si es de la asignatura) como `defaultId` de los temas, y pasa `defaultTab = "resumen"` a ese tema si `apartado === "resumen"`.
- **Shared:**
  - `SummaryInput = z.string().trim().min(1, "El resumen está vacío").max(50_000, "El resumen es demasiado largo (máx. 50 000 caracteres)")`, en un módulo puro (p. ej. `figure-input.ts` o un `summary-input.ts` nuevo) para que lo importen la acción, la herramienta y el unit sin `server-only`;
  - `topic_id: id.optional()` y `exercise_type_id: id.optional()` en las dos herramientas de figuras.
- **Docs:** `CLAUDE.md` («Estudiar con Claude»: figuras del tema y resumen; migraciones: `…_resumen_tema.sql`) y `docs/decisiones.md` (D-031 y siguientes con lo resuelto en la sección 11).
- **Reparto orientativo (≈7 tareas):**
  - T1: migración, `types.ts` y tests de BD (CA-10, CA-13 parte de BD);
  - T2: figuras del tema en `figure-input.ts` y `figures.ts`, y las herramientas de figuras (CA-4 parte, CA-9, CA-11);
  - T3: `saveTopicSummary`, `summary.ts`, `ver_resumen_tema`, `guardar_resumen_tema`, `asignatura` y `loadStudyBase` sin resumen (CA-5 a CA-8, CA-12);
  - T4: `ask.ts`, `ask-claude.tsx` y `ask-actions` (CA-1 a CA-3, CA-13);
  - T5: pestaña Resumen, `summaryFigures` y pestañas que caben (CA-14 a CA-17);
  - T6: enlace `?tema=&apartado=` y url del aviso (CA-18);
  - T7: docs.
  - T2 y T4 se pueden hacer en paralelo tras T1. T3 depende de T2. T5 depende de T3 y T4.
- **Alternativas descartadas:**
  - *Tabla `topic_summaries` con historial:* el usuario quiere un resumen por tema que Claude reescribe. Las columnas ya existen.
  - *Tabla `topic_figures` aparte:* duplicaría recorte, dibujo, firma y borrado. Una columna más en `study_figures` con un `check` reutiliza todo.
  - *Herramientas de figuras nuevas para el tema* (`guardar_figura_recorte_tema`…): más herramientas que Claude tiene que elegir, con la misma lógica.
  - *Guardar con modo «añadir al final»:* ampliar bien es reordenar e integrar, no pegar al final. Claude lee el actual y manda el texto entero.
  - *Seguir devolviendo el texto en `asignatura`:* con resúmenes de decenas de miles de letras por tema, cada llamada se comería el contexto del chat.

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `supabase/migrations/20261207000000_resumen_tema.sql`. No se edita ninguna migración aplicada.
  ```sql
  -- Figuras colgadas de un tema (para su resumen) además de las de un tipo de ejercicio
  alter table public.study_figures
    alter column exercise_type_id drop not null,
    add column topic_id uuid references public.topics (id) on delete cascade,
    add constraint study_figures_one_owner check (num_nonnulls(exercise_type_id, topic_id) = 1);
  create index on public.study_figures (topic_id);

  -- «Usados antes» también para los resúmenes
  alter table public.claude_requests
    drop constraint claude_requests_kind_check,
    add constraint claude_requests_kind_check check (kind in ('types', 'guide', 'practice', 'summary'));

  comment on column public.topics.summary is 'Resumen del tema en Markdown; lo escribe Claude por MCP (spec 011)';
  ```
  - `topics.summary` y `topics.summary_at` ya existen (fase 5): no se tocan. Los resúmenes de Gemini se quedan (DP-2).
  - Las filas actuales de `study_figures` tienen todas `exercise_type_id` (era `not null`), así que cumplen el `check`.
  - El nombre `claude_requests_kind_check` es el que Postgres da al `check` en línea de `…_peticiones_claude.sql`. Antes de aplicarla en producción, compruébalo con `select conname from pg_constraint where conrelid = 'public.claude_requests'::regclass and contype = 'c';`.
  - No hay tabla nueva: `tests/support/tables.ts` no cambia (la fila mínima de `study_figures` sigue valiendo) y `rls.test.ts` la cubre igual. No hay enum nuevo: `catalogos.test.ts` no cambia.
  - `src/lib/types.ts`: `ClaudeRequest.kind` con `"summary"`. Si se crea el tipo `StudyFigure`, con `exercise_type_id: string | null` y `topic_id: string | null`.
- **API (MCP):**
  - Nuevas: `ver_resumen_tema { topic_id }` y `guardar_resumen_tema { topic_id, resumen }`.
  - `guardar_figura_recorte` y `guardar_figura_dibujo`: `exercise_type_id` pasa a opcional y se añade `topic_id` opcional (exactamente uno). Los chats que mandan `exercise_type_id` siguen funcionando.
  - `asignatura`: deja de devolver `resumen` (texto) por tema y devuelve `tiene_resumen` y `resumen_actualizado`. Es un cambio de salida: un chat ya abierto que esperara `resumen` lo tiene que pedir con `ver_resumen_tema`. Lo explica la descripción.
  - No hay rutas HTTP nuevas. La ficha de la asignatura acepta `?tema=` y `?apartado=`.
- **Orden de despliegue** (el usuario aplica la migración a mano):
  1. Aplicar la migración en Supabase (SQL editor) **antes** de subir el código. Es compatible con el código de ahora: solo relaja un `not null`, añade una columna nula y amplía un `check`.
  2. Comprobar que está: `select column_name from information_schema.columns where table_name = 'study_figures' and column_name = 'topic_id';` devuelve una fila.
  3. Subir a `main` (Vercel despliega).
  4. Reconectar el conector en claude.ai para que vea las herramientas nuevas.
  - Si el código llegara antes que la migración: guardar figuras con `topic_id` daría error a Claude, guardar una petición de resumen enseñaría el error en la hoja (el mensaje ya está copiado), y el resto funciona, porque `summary` ya existe. No se rompe ninguna pantalla, pero el orden 1 → 3 es obligatorio.

## 7. Choques con la app actual
- **D-022 (sin Gemini; los datos generados se conservan):** se respeta. Los resúmenes viejos se enseñan y se pueden rehacer con Claude. `topics.summary` deja de ser «de Gemini» y pasa a ser de Claude: hay que actualizar el comentario de la fase 5 en `CLAUDE.md` (no la migración).
- **D-018 y spec 004 (figuras solo en guías y tandas):** la 004 dejaba fuera «Imágenes en resúmenes de tema». Esta spec lo **amplía**: figuras también colgadas de un tema. Hace falta una decisión nueva que lo registre (sustituye en parte a D-018). `study_figures.exercise_type_id` deja de ser `not null`, y el código que lo da por hecho (`figureUrls(typeId)`, `FIGURE_SCOPE`) se revisa. `figureUrls` de guías y tandas no cambia.
- **D-021 (se guardan las peticiones de tipos, guías y tandas):** se amplía con los resúmenes (`kind = 'summary'`). Hace falta una decisión nueva que lo registre.
- **D-023 (ficha de asignatura con pestañas):** se añade una pestaña al tema y «Tipos de ejercicio» pasa a «Tipos». No cambia el diseño elegido.
- **D-029 (dominio automático):** el resumen no es una señal del dominio. No cambia.
- **`TopicPanel` ya enseña «Resumen» si hay texto** (`topic-item.tsx:210`): se sustituye por la pestaña fija.
- **`loadStudyBase` lee `topics.*`:** hoy `getPriorityTopics` reparte el tema entero, y `resumen_de_hoy` lo manda en JSON a Claude con el `summary` dentro. Con resúmenes largos, eso hincharía Hoy y cada llamada de Claude. Se resuelve leyendo columnas sin `summary` (CA-12). Riesgo: algún sitio que use `Topic` completo desde `loadStudyBase`; lo detecta `tsc` al cambiar el tipo.
- **`asignatura` del MCP:** cambia su salida (ver 6).
- **Caché de pantallas:** `guardar_resumen_tema` va por `mutate()`, que en el contexto MCP no refresca. La app lo ve al volver (`RefreshOnReturn`, más de 1 min fuera, y `markAskedClaude` al abrir Claude) o al abrir el aviso (navegación nueva). Las URL firmadas de las figuras viven más que los 5 min de `screenCache()`, igual que en las guías.
- **`SubjectView` con `searchParams`:** cada combinación `tema`/`apartado` es una entrada de caché distinta. Los enlaces normales (sin parámetros) no cambian. `Tabs` guarda la elección con `useState`: si la ficha ya estaba montada y se navega a otro `?tema=` sin recargar, puede quedarse en el tema anterior. Es aceptable: el aviso abre una navegación nueva.
- **Backlog #4 (FK sin RLS):** `study_figures.topic_id` es otra FK. Se mitiga igual que en la 004: se comprueba que el tema es visible antes de insertar.
- **Peso de la ficha (`Tabs` monta los paneles ocultos, `tabs.tsx:62-66`):** la ficha pinta en el servidor el resumen de **todos** los temas, con KaTeX, dentro de la carga cacheada que precargan los enlaces con `prefetch`. La lista de Asignaturas (`estudios/(tabs)/page.tsx:41`) precarga todas las fichas. En el peor caso son hasta 50 000 letras por tema. Se acepta en esta spec (DP-16):
  - es lo mismo que ya pasa con las guías, que se precargan desde la lista de tipos;
  - el HTML va comprimido;
  - lo normal («Normal» por defecto) son unos pocos miles de letras por tema.

  Queda como riesgo (sección 8). Si la ficha se nota lenta, el arreglo es cargar el resumen solo al abrir su pestaña, en una spec aparte.
- **Tests existentes:**
  - `tests/unit/schemas.test.ts:37-56`: el test «las herramientas que citan los mensajes de «Pedir a Claude» existen» compara con `toEqual` una lista exacta. Se cambia: los kinds pasan a incluir `"summary"` y la lista suma `guardar_resumen_tema` y `ver_resumen_tema`, en orden alfabético. Es un test de la spec 002 que esta spec modifica a propósito.
  - `tests/integ/figures.test.ts`: sigue valiendo, porque `exercise_type_id` sigue aceptándose y los mensajes de error no cambian.
  - `src/features/estudios/ask.test.ts`: se añade el caso `summary`. El de la guía (`ejemplos` numérico en `describeRequest`) no cambia.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Las cuatro pestañas no caben en el iPhone y «Resumen» queda escondida tras un desplazamiento sin barra | Alta (sin cambios) | Medio | «Tipos» en vez de «Tipos de ejercicio», hueco de 16 px por debajo de `md`, CA-17 lo comprueba y, si falla, texto a 13 px (DP-14) |
| Claude manda un resumen muy largo y se pasa del tope, o el chat se queda sin contexto al leerlo y reenviarlo | Media | Medio | Tope de 50 000 letras con error claro; «Corto» y «Normal» en el formulario; `asignatura` ya no devuelve el texto |
| Al ampliar, Claude reescribe y pierde partes que valían | Media | Medio | El mensaje pide conservar lo que vale; se puede pedir «rehacer» u otra ampliación. No hay historial (fuera de alcance) |
| Claude cita figuras que no existen o de un tipo ya borrado | Media | Bajo | `aviso` al guardar (CA-8); en pantalla salen como texto |
| Se despliega el código antes de aplicar la migración | Baja | Medio | Orden de despliegue en la sección 6, con la consulta de comprobación; sin la migración no se rompe ninguna pantalla |
| El `check` de `claude_requests` tiene otro nombre en producción y el `drop constraint` falla | Baja | Bajo | La migración falla entera (no se aplica a medias); se comprueba el nombre antes (sección 6) |
| Queda alguna lectura del texto del resumen fuera de la ficha | Baja | Bajo | Tipo `TopicBase` en `loadStudyBase` (lo detecta `tsc`) y CA-12 |
| La ficha de una asignatura pesa más (todos los resúmenes con KaTeX en el HTML precargado) y se nota en el móvil | Media | Medio | Se acepta (DP-16): «Normal» por defecto, tope de 50 000 letras, HTML comprimido y el mismo patrón que las guías. Si se nota, spec aparte para cargarlo al abrir la pestaña |
| Un `figura:` mal escrito tira la ficha o el guardado (error de Postgres por un id que no es uuid) | Media | Alto | `figureIds` solo devuelve uuid y sin repetidos (CA-4, CA-14) |
| Una petición guardada con `modo: rehacer` se aplica a otro tema sin querer | Baja | Medio | `modo` no se guarda ni se enseña en «Usados antes» (CA-3, CA-13) |
| Figuras huérfanas al rehacer el resumen | Alta | Bajo | Se borran con el tema; `ver_resumen_tema` las lista para reutilizarlas (DP-8) |
| Integración y e2e no se ejecutan (sin Docker) y pueden quedar rotos sin que se note | Media | Medio | Se escriben siguiendo los tests vecinos (`figures.test.ts`, `figuras.spec.ts`, `ask.test.ts`). El unit y `tsc` corren en CI. Pasarlos en local en cuanto haya Docker |

## 9. Requiere diseño
**No.** No hay pantallas nuevas: es una pestaña más dentro de la tarjeta del tema, con un texto, una fecha, un botón que ya existe (`AskClaude`) y `<Markdown>`, como la guía de un tipo de ejercicio. El único ajuste de layout (que las cuatro pestañas quepan en el iPhone) queda resuelto en DP-14 y lo comprueba CA-17.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 7/10 | Pedido por el usuario; completa el método de estudio con la teoría, que hoy solo está en los PDF |
| Impacto en el objetivo del proyecto | 7/10 | Estudios es el módulo central y esto reutiliza lo de Claude que ya funciona |
| Urgencia / desbloquea otras | 4/10 | No bloquea nada; mejora el día a día de estudio |
| **Importancia** (media) | **6/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **6/10** | Una migración pequeña, dos herramientas con un patrón conocido, ampliar las figuras y una pestaña; ~7 tareas |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **6,0** | |

## 11. Decisiones pendientes
El usuario delegó todas las decisiones en el planificador (2026-12-05). Ya decidido por el usuario: solo Claude escribe el resumen (en la app solo se lee), un resumen por tema que Claude reescribe o amplía leyendo antes el actual, e imágenes de recortes de los PDF del tema y dibujos de Claude, sin fotos subidas.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Dónde se guarda el resumen? | (a) `topics.summary` y `summary_at`, que ya existen; (b) tabla `topic_summaries` con historial | (a): un resumen por tema, sin tabla ni RLS nuevas (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-2 | ¿Qué pasa con los resúmenes viejos de Gemini? | (a) se conservan y se enseñan igual; (b) se borran en la migración; (c) se conservan con la etiqueta «resumen antiguo» | (a): D-022 dice que se conservan, y Claude los lee y rehace cuando se le pida. (c) necesitaría otra columna para distinguirlos (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-3 | ¿Cómo se cuelgan las figuras de un tema? | (a) `study_figures.topic_id` como alternativa a `exercise_type_id`, con `check` de que hay exactamente uno; (b) tabla `topic_figures`; (c) `topic_id` siempre relleno y `exercise_type_id` opcional | (a): reutiliza recorte, dibujo, firma y borrado; las filas actuales siguen valiendo. (c) obligaría a rellenar las viejas (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-4 | ¿Herramientas de figuras nuevas o ampliar las que hay? | (a) `guardar_figura_recorte` y `guardar_figura_dibujo` aceptan `topic_id` o `exercise_type_id`; (b) dos herramientas nuevas para el tema | (a): menos herramientas y la misma lógica (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-5 | ¿Cómo lee Claude el resumen? | (a) `ver_resumen_tema` nueva, y `asignatura` solo dice si hay resumen y su fecha; (b) seguir devolviendo el texto en `asignatura` | (a): `asignatura` se llama mucho y no debe cargar decenas de miles de letras por tema. Además, `ver_resumen_tema` da las figuras y los archivos que necesita para escribirlo (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-6 | ¿Guardar sustituye o añade? | (a) siempre sustituye: para ampliar, Claude manda el texto completo; (b) parámetro `modo: añadir` que pega al final | (a): ampliar bien es integrar, no pegar al final; y es más simple (alta) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-7 | ¿Se guardan las peticiones de resumen en «Usados antes»? | (a) sí, `kind = 'summary'` (cambia el `check` de `claude_requests`); (b) no | (a): se piden en todos los temas con las mismas opciones y cuesta una línea de migración (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-8 | ¿Se borran las figuras que el resumen deja de citar al rehacerlo? | (a) no: se borran con el tema y `ver_resumen_tema` las lista para reutilizarlas; (b) sí, al guardar | (a): igual que la spec 004, sin riesgo de borrar una figura que Claude acaba de crear; ocupan poco (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-9 | ¿Qué figuras se pueden ver en el resumen? | (a) cualquier figura propia que cite (del tema o de un tipo); (b) solo las colgadas del tema | (a): permite reutilizar las de las guías sin recortarlas otra vez, y RLS ya deja fuera las ajenas (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-10 | Si el resumen cita una figura que no existe, ¿se guarda? | (a) sí, con un `aviso` en la respuesta; (b) se rechaza | (a): no obliga a reenviar decenas de miles de letras por una figura; en pantalla sale como texto (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-11 | ¿A dónde lleva el aviso? | (a) a la ficha con el tema y la pestaña Resumen abiertos (`?tema=&apartado=resumen`); (b) solo a la ficha de la asignatura | (a): tocar el aviso y leer el resumen; cuesta leer `searchParams` con el patrón de `CalendarView` (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-12 | Tope del resumen | (a) 50 000 caracteres; (b) sin tope; (c) 20 000 | (a): da para un tema largo, y queda cerca de los trozos de 45 000 de `leer_archivo`, que ya funcionan bien con Claude (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-13 | ¿Qué pestaña del tema se abre por defecto? | (a) «Tipos», como ahora; (b) «Resumen» si existe | (a): no cambia el flujo de práctica; al resumen se llega con un toque o desde el aviso (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-14 | ¿Cómo caben cuatro pestañas en la tarjeta del iPhone (~317 px útiles)? | (a) «Tipos de ejercicio» pasa a «Tipos», con hueco de 16 px por debajo de `md`; si no basta, texto de 13 px; (b) dejar que se desplacen (la barra no se ve); (c) poner «Resumen» en otro sitio | (a): «Resumen» se ve sin desplazar y el panel ya explica qué son los tipos. (b) la esconde, y (c) contradice la petición (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-15 | Campos del formulario «Pedir a Claude» | (a) los de 2.2: qué hacer con el actual (`modo`, solo si existe, sin guardarse en «Usados antes»), extensión, ejemplos prácticos (`practicos`), figuras y qué leer, con las frases exactas de 2.2, más texto libre; (b) solo texto libre | (a): cubre lo que pidió el usuario (extensión, ejemplos, imágenes y archivos) con valores por defecto razonables; para archivos concretos está el texto libre (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-16 | La ficha pinta los resúmenes de todos los temas (paneles ocultos montados y precargados). ¿Se carga solo el del tema abierto? | (a) aceptarlo y documentarlo, como las guías; (b) cargar y pintar el resumen al abrir la pestaña (ruta o acción aparte); (c) precargar la ficha sin `prefetch` desde Asignaturas | (a): no amplía el alcance, sigue el patrón actual y lo normal son resúmenes de pocos miles de letras; (b) queda para una spec aparte si se nota lento; (c) quitaría la carga instantánea de todas las fichas (media-baja) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
| DP-17 | ¿Se bloquean las imágenes por enlace externo en el resumen? | (a) no: se pinta como en las guías, y el mensaje pide usar solo `figura:`; (b) sí, con una opción de `<Markdown>` que solo deje `figura:` | (a): mismo comportamiento que las guías y sin riesgo de XSS (no hay `rehype-raw`). Bloquearlas solo aquí sería incoherente, y bloquearlas en todo cambia la spec 004 (media) | (a) · Decidida por el planificador (el usuario delegó, 2026-12-05) |
