# Spec 015 — Publicaciones de LinkedIn escritas por Claude

> Estado: aprobada (2026-12-13) · Fecha: 2026-12-13 · Backlog: #18 · Rama: `feat/015-linkedin`

## 1. Resumen
Claude, en **cualquier conversación** de claude.ai, puede dejar guardada en root una **publicación de LinkedIn completa**: el texto entero listo para copiar y pegar (con la separación de párrafos tal cual), **una imagen** que dibuja él, y el **día y la hora recomendados** para publicarla. En la app salen en una pestaña nueva **«LinkedIn»** dentro de Contenido, con un botón de copiar el texto, la imagen y el momento recomendado. El día que toca, el aviso de la mañana te lo recuerda y el calendario global lo muestra. Es para el dueño y su pareja, cada uno con sus datos. Ahora, porque el usuario quiere que Claude vaya acumulando posts a partir de lo que hablan, sin tener que pedírselo cada vez.

## 2. Idea detallada

### 2.1 La pestaña «LinkedIn» (Contenido)
- Contenido pasa de «solo TikTok» a **TikTok y LinkedIn**. La barra de pestañas queda: **Calendario · Pipeline · Ideas · LinkedIn** (`/contenido/linkedin`). Calendario, Pipeline e Ideas no cambian (siguen siendo de TikTok).
- **Sin publicaciones:** `EmptyState` con el texto «Aún no hay publicaciones de LinkedIn. Claude las deja aquí cuando le pides un post o cuando de lo que habláis sale uno bueno.»
- **Con publicaciones:** una lista de tarjetas, **primero las pendientes por fecha (la más próxima arriba) y después las publicadas (la más reciente arriba)**. Cada tarjeta:
  - **Cabecera:** el título (solo para reconocerlo, no forma parte del texto del post) y un chip de estado: «Pendiente», «Pasó el día» (pendiente con el día ya pasado) o «Publicado».
  - **Cuándo publicarlo:** «Mar 15 dic · 8:30» (`postWhenLabel`: `formatDay` con la inicial en mayúscula + hora) y, debajo en pequeño, el motivo que dio Claude («Martes a primera hora: es cuando más gente de tu sector abre LinkedIn.»).
  - **La imagen**, si la hay, a todo el ancho de la tarjeta, con su descripción como texto alternativo, y un enlace «Abrir imagen» (nueva pestaña) para guardarla en el móvil con una pulsación larga.
  - **El texto completo del post**, tal como se publicará, con los saltos de línea y las líneas en blanco entre párrafos respetados (`whitespace-pre-wrap`).
  - **Botones** (44 px mínimo): **«Copiar texto»** (copia el texto exacto al portapapeles, con las líneas en blanco entre párrafos; confirma «Copiado» un momento), **«Marcar como publicado»** (o «Marcar como pendiente» si ya lo está) y **«Borrar»** (con confirmación «¿Borrar «T»?»; borra también la imagen).
- La app **no edita** los posts: para cambiar algo, se lo pides a Claude en el chat («cámbiale el principio al post del martes») y él lo guarda de nuevo. Tampoco publica en LinkedIn: copias y pegas tú.

### 2.2 Claude (MCP)
- **`guardar_post_linkedin`** (nueva). Entrada:

  | Campo | Regla |
  |---|---|
  | `id` | opcional, uuid. Con `id` edita ese post; sin `id` crea uno nuevo |
  | `titulo` | 1 a 120 letras, para reconocerlo en la lista |
  | `texto` | 1 a 3 000 letras (el tope de LinkedIn). Es el post **completo y listo para pegar**: gancho en la primera línea, párrafos cortos separados por una línea en blanco, cierre con pregunta o llamada a la acción y, si procede, los hashtags al final |
  | `dia` | `YYYY-MM-DD`, una fecha real, **hoy o posterior** (hora de Madrid) |
  | `hora` | `HH:MM` (24 h) |
  | `motivo` | opcional, hasta 300 letras: por qué ese día y esa hora |
  | `imagen_svg` | opcional: el dibujo de la imagen, en SVG con `viewBox` y sin scripts ni enlaces externos (las mismas reglas de seguridad que las figuras). Recomendado 1200×627 (apaisada) o 1080×1350 (vertical). Puede llevar fondo de color |
  | `imagen_descripcion` | opcional, hasta 300 letras: texto alternativo de la imagen. Obligatorio si hay `imagen_svg` |

  - **El texto se normaliza** antes de guardar (`normalizePostText`): `\r\n` pasa a `\n`, se quitan los espacios al final de cada línea, tres o más saltos seguidos pasan a dos y se recortan los extremos. Los saltos dobles entre párrafos se **conservan**.
  - **Sin `id`:** crea el post como pendiente.
  - **Con `id`:** edita título, texto, día, hora y motivo. Si trae `imagen_svg`, **sustituye** la imagen (y borra el archivo anterior después de guardar); si no la trae, **conserva** la que hay. Un post ajeno o inexistente devuelve `{ error: "Post no encontrado" }`. Editar **no** cambia si estaba publicado.
  - **Errores (no guarda nada, no deja archivos):** día pasado («El día ya pasó: elige hoy o uno posterior»), SVG no válido o que no se puede dibujar, `imagen_svg` sin `imagen_descripcion`, y cualquier límite de longitud.
  - **Guarda en silencio:** no manda push ni crea un aviso, porque Claude puede guardar posts por iniciativa propia y no debe llenar el móvil. Lo que ves es el post en la pestaña, y el recordatorio llega el día que toca (2.4).
  - Devuelve `{ id, mensaje, aviso? }`. `aviso` sale si ya hay **otro post pendiente ese mismo día**: «Ya hay otro post pendiente ese día: «T»». Se guarda igual.
  - **La descripción de la herramienta** le dice a Claude, entre otras cosas:
    - que la use **por iniciativa propia** cuando de la conversación salga algo que valga un post de LinkedIn (una idea, un aprendizaje, un proyecto, una opinión), sin esperar a que se lo pida, y que cuando lo haga se lo diga al usuario en una línea;
    - que escriba el post **entero y listo para pegar**, con párrafos cortos separados por una línea en blanco, sin explicaciones ni comillas alrededor, y en el tono del usuario;
    - que dibuje **una imagen** que acompañe al post (un esquema, una cifra grande, una cita, un antes/después), con texto grande y legible, y la letra DejaVu Sans (la única que hay), sin imágenes externas;
    - que elija **día y hora** con criterio (por defecto, de martes a jueves por la mañana, entre las 8:00 y las 10:00, o a mediodía, y **sin repetir día** con otro post pendiente), y que **mire antes `ver_posts_linkedin`** para no repetir temas ni fechas.
- **`ver_posts_linkedin`** (nueva, solo lectura). Sin entrada. Devuelve `{ hoy, posts }`: todos los **pendientes** y los **10 últimos publicados**, cada uno con `id`, `titulo`, `texto` completo, `dia`, `hora`, `motivo`, `tiene_imagen`, `publicado` (true/false) y `publicado_el`. Es lo que Claude lee antes de guardar y para editar uno existente.
- Claude **no puede borrar ni marcar como publicado**: lo hace el usuario en la app.

### 2.3 La imagen
- Se convierte el SVG a **PNG** en el servidor con el mismo método que las figuras de guías y resúmenes (`@napi-rs/canvas`, fuente de `assets/fonts`, `prepareSvg`) y se guarda en el bucket `files` en `{user_id}/linkedin/<uuid>.png`. Una sola imagen por post. La app la enseña con una URL firmada.
- Al **borrar el post** se borra su archivo. Al **sustituir la imagen** de un post, se borra la anterior después de guardar la nueva.
- No se suben fotos a mano (decisión del usuario): la imagen es siempre un dibujo de Claude.

### 2.4 Aviso del día y calendario
- **Aviso de la mañana:** el resumen «Buenos días · hoy en root» (cron `?momento=manana`) añade a su línea de contenido los posts pendientes de hoy: «LinkedIn: «Título» a las 8:30». Va bajo el interruptor de **«Grabar o publicar hoy»** (`NOTIFICATIONS.contenido`) de Ajustes: no hay un interruptor nuevo.
  - El cron solo corre dos veces al día: el recordatorio llega por la mañana con la hora recomendada, **no** a la hora exacta.
  - Los posts de días pasados sin publicar no avisan; se quedan con el chip «Pasó el día».
- **Calendario global:** cada post pendiente o publicado sale en su día, en el área **Contenido**: título «Publicar en LinkedIn «T»» y subtítulo con la hora («A las 8:30»); los publicados salen marcados como hechos. Enlaza a `/contenido/linkedin`. También lo ve `ver_calendario`.
- **Hoy** y la cabecera de Contenido (`ContentTodayChip`) **no cambian**.

## 3. Criterios de aceptación

| Id | Dado | Cuando | Entonces | Nivel de test |
|----|------|--------|----------|---------------|
| CA-1 | `LinkedinPostInput` (puro) | se validan entradas | rechaza título vacío o de 121 letras, texto vacío o de 3 001, motivo de 301, descripción de 301, `dia` que no es fecha real (`2026-02-30`) o con otro formato, `hora` que no es `HH:MM` (`25:00`, `9:5`), `id` que no es uuid; acepta 120, 3 000 y 300; `imagen_svg` sin `imagen_descripcion` se rechaza | unit |
| CA-2 | `normalizePostText` (puro) | se llama con `"Hola  \r\n\r\n\r\n\r\nSegundo párrafo\t\n\nFin  "` y con un texto de un solo párrafo | devuelve `"Hola\n\nSegundo párrafo\n\nFin"` (saltos dobles conservados, tres o más reducidos a dos, sin espacios al final de línea ni `\r`) y el de un párrafo, sin cambios salvo los extremos | unit |
| CA-3 | `postDayError(dia, hoy)` (puro) | `dia` es ayer, hoy y mañana | ayer da «El día ya pasó: elige hoy o uno posterior»; hoy y mañana dan `null` | unit |
| CA-4 | los esquemas MCP | se miran | `guardar_post_linkedin` y `ver_posts_linkedin` existen en `MCP_TOOLS`; `ver_posts_linkedin` no pide entrada; la descripción de `guardar_post_linkedin` menciona la iniciativa propia, `ver_posts_linkedin`, la línea en blanco entre párrafos y «hoy o posterior»; la lista de herramientas citadas por los mensajes de «Pedir a Claude» no cambia (esta spec no añade ningún mensaje) | unit |
| CA-5 | un usuario sin posts | `guardar_post_linkedin` con título, texto de tres párrafos, día futuro, hora, motivo y un SVG válido con descripción | crea una fila pendiente (`published_at` nulo) con el texto normalizado y `image_path` en `<userId>/linkedin/`; el PNG existe en Storage; devuelve `id`; **no** crea ningún aviso en `notifications` | integ |
| CA-6 | un usuario | `guardar_post_linkedin` con día pasado; con SVG que trae `<script>`; con SVG sin `viewBox`; con `imagen_svg` y sin descripción | cada una devuelve `{ error }`, sin fila nueva y sin archivo nuevo en `<userId>/linkedin/` | integ |
| CA-7 | un post con imagen | `guardar_post_linkedin` con su `id` y otro texto y otra hora, sin `imagen_svg`; luego con `imagen_svg` nuevo | la primera cambia texto y hora y **conserva** `image_path`; la segunda cambia `image_path`, el archivo viejo ya no existe y el nuevo sí; `published_at` no cambia | integ |
| CA-8 | dos posts pendientes el mismo día | se guarda el segundo | se guarda y la respuesta trae `aviso` con el título del primero; un post en otro día no genera `aviso` | integ |
| CA-9 | el usuario A con un post | B llama a `guardar_post_linkedin` con el `id` de A, a `ver_posts_linkedin`, a `setPostPublished` y a `deleteLinkedinPost` con ese id | la primera devuelve «Post no encontrado»; `ver_posts_linkedin` de B no lo incluye; las otras no cambian nada; el post de A y su archivo siguen igual | integ |
| CA-10 | 3 posts pendientes y 12 publicados | `ver_posts_linkedin` | devuelve los 3 pendientes y solo los 10 publicados más recientes, con `texto` completo (con `\n\n`), `dia`, `hora`, `motivo`, `tiene_imagen`, `publicado` y `hoy`; sin posts devuelve `posts: []` | integ |
| CA-11 | un post pendiente con imagen | `setPostPublished(id, true)`, luego `(id, false)`, y `deleteLinkedinPost(id)` | la primera pone `published_at`; la segunda lo vuelve a nulo; el borrado quita la fila y el PNG de Storage | integ |
| CA-12 | un post pendiente mañana y uno publicado hoy | `getCalendarItems` de esos días | salen con `area: "contenido"`, `href: "/contenido/linkedin"`, título «Publicar en LinkedIn «T»», subtítulo con la hora, y el publicado con `done: true` | integ |
| CA-13 | un post pendiente hoy, otro pendiente mañana y otro publicado hoy | el cron de la mañana (`?momento=manana`) con y sin el interruptor «Grabar o publicar hoy» | con el interruptor, el resumen incluye «LinkedIn: «T» a las <hora>» solo del pendiente de hoy; sin él, no incluye nada de LinkedIn | integ |
| CA-14 | un usuario sin posts, en el móvil | abre `/contenido` y pulsa la pestaña «LinkedIn» | la barra tiene Calendario · Pipeline · Ideas · LinkedIn y se ve el estado vacío con su texto | e2e |
| CA-15 | un post pendiente sembrado con imagen y un texto de tres párrafos, y uno publicado | se abre «LinkedIn» | el pendiente sale antes que el publicado; se ve el título, «Pendiente», el día y la hora, el motivo, la imagen (`naturalWidth` > 0) y el texto con sus líneas en blanco (el `innerText` del bloque contiene `\n\n`); el otro, con el chip «Publicado» | e2e |
| CA-16 | un post pendiente | se pulsa «Copiar texto»; «Marcar como publicado» y se recarga; «Marcar como pendiente»; «Borrar» y se confirma | el botón pasa a «Copiado»; tras recargar el chip es «Publicado» y el botón dice «Marcar como pendiente»; tras volver, «Pendiente»; tras borrar la tarjeta desaparece y vuelve el estado vacío | e2e |

## 4. Fuera de alcance
- **Publicar en LinkedIn desde la app** o por su API, programar publicaciones allí, o leer métricas (como en TikTok, no hay métricas).
- Editar el texto, el día o la hora a mano en la app (se lo pides a Claude), y subir una foto propia en lugar de la imagen de Claude.
- Más de una imagen por post, carruseles, vídeo, encuestas o documentos PDF.
- Un recordatorio a la hora exacta (el cron solo corre dos veces al día): el aviso sale en el resumen de la mañana.
- Aviso por push cada vez que Claude guarda un post.
- Que Claude borre posts o los marque como publicados.
- Cambiar «Hoy» o la cabecera de Contenido para mostrar LinkedIn.
- Generar fotos realistas con IA de imágenes (Higgsfield u otras): la imagen es un dibujo SVG de Claude.
- Un botón «Pedir a Claude» con formulario: se le pide en el chat, que es lo que quiere el usuario.

## 5. Cómo se implementaría
- **Enfoque:** tabla `linkedin_posts` con RLS; imagen en Storage con el mismo método de dibujo que las figuras; dos herramientas MCP; pestaña nueva en Contenido; una línea más en el cron de la mañana y un tipo más en el calendario global.
- **Backend:**
  - `features/contenido/linkedin-input.ts` (puro): `LinkedinPostInput`, `normalizePostText`, `postDayError`.
  - `features/estudios/figures.ts`: se **exporta** `drawSvgToPng(svg)` (hoy el dibujo está dentro de `saveDrawing`), que registra fuentes, usa `prepareSvg` y `toPng`; `saveDrawing` lo reutiliza sin cambiar su comportamiento. No se toca nada más de las figuras.
  - `features/contenido/linkedin.ts` (`server-only`): `savePost(input)` (crear o editar; dibuja el PNG antes de escribir, sube a `{user_id}/linkedin/<uuid>.png`, inserta o actualiza, borra el PNG nuevo si falla la escritura y el viejo después de guardar), `listPostsForClaude()`, `getLinkedinPosts()` (para la pantalla, con URLs firmadas por `signPaths`) y `postsOn(day)` (para el cron).
  - `features/contenido/linkedin-actions.ts` (`"use server"`): `setPostPublished(id, done)` y `deleteLinkedinPost(id)` (con `removeRowFile`), siempre por `mutate()`.
  - `features/calendario/queries.ts`: `linkedin_posts` entre `from` y `to` como `type: "post"`, área `contenido`.
  - `app/api/cron/notificaciones/route.ts`: en el resumen de la mañana, la línea de contenido suma los posts pendientes de hoy (bajo `on.contenido`).
  - `features/mcp/tools.ts`: `guardar_post_linkedin` y `ver_posts_linkedin`.
  - `lib/types.ts`: `LinkedinPost`.
- **Frontend:**
  - `app/(app)/contenido/(tabs)/layout.tsx`: pestaña «LinkedIn»; `app/(app)/contenido/(tabs)/linkedin/page.tsx` con el patrón de la casa (cabecera estática + `<Suspense>` + vista con `"use cache: private"` y `screenCache()`).
  - `features/contenido/components/linkedin-post.tsx`: tarjeta (servidor) y el botón de copiar (`CopyButton`, que ya existe), `ActionButton` para marcar y borrar. Todo con tokens, sin hex.
- **Docs:** `CLAUDE.md` (Contenido pasa a TikTok y LinkedIn; migración; MCP), `docs/decisiones.md` (D-040), `docs/backlog.md` (#18) y `ESTADO.md` (orden de despliegue).
- **Reparto orientativo (≈4 tareas):** T1 migración, tipos, `linkedin-input.ts` y fila mínima; T2 `drawSvgToPng`, `linkedin.ts`, acciones y herramientas MCP; T3 calendario, cron y pantalla; T4 docs.
- **Alternativas descartadas:**
  - *Reusar `videos` o `content_ideas`:* tienen pipeline, formato de vídeo y fechas de grabar y editar que no aplican.
  - *Imagen subida a mano o generada por otra IA:* el usuario eligió que la dibuje Claude; es lo que la app ya sabe hacer.
  - *Avisar por push cada vez que Claude guarda:* con guardado por iniciativa propia llenaría el móvil.
  - *Recordatorio programado a la hora exacta con `send_at`:* el cron solo corre dos veces al día, así que llegaría tarde.

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `supabase/migrations/20261213000000_linkedin_posts.sql`.
  ```sql
  create table public.linkedin_posts (
    like private.owned including all,
    title        text not null check (char_length(title) between 1 and 120),
    body         text not null check (char_length(body) between 1 and 3000),
    image_path   text unique,
    image_alt    text check (image_alt is null or char_length(image_alt) <= 300),
    publish_date date not null,
    publish_time time not null,
    reason       text check (reason is null or char_length(reason) <= 300),
    published_at timestamptz
  );
  create index on public.linkedin_posts (publish_date);
  select private.setup_owned_table('public.linkedin_posts');
  ```
  - Solo crea una tabla: compatible con el código actual. Bajada: `drop table public.linkedin_posts` (los PNG quedarían en Storage).
  - Fila mínima en `tests/support/tables.ts`: `linkedin_posts: { title: "Post", body: "Texto", publish_date: "2026-12-20", publish_time: "09:00" }`. No hay enum nuevo.
  - `CalendarItem.type` gana `"post"`; el MCP que lo usa (`mover`, `marcar_hecho`) no lo acepta (no cambia).
- **API (MCP):** nuevas `guardar_post_linkedin` y `ver_posts_linkedin`. Ninguna herramienta existente cambia.
- **Orden de despliegue** (el usuario aplica la migración a mano): aplicar la migración en Supabase → subir a `main` → reconectar el conector en claude.ai. Si el código llegara antes que la migración, el calendario global y la pestaña fallarían al leer `linkedin_posts`: el orden es obligatorio.

## 7. Choques con la app actual
- **Decisión «Contenido: solo TikTok»** (CLAUDE.md y fase 3): se amplía a TikTok y LinkedIn. Hace falta una decisión nueva (D-040). «Sin métricas ni puntuación de ideas» se mantiene.
- **Orden de despliegue:** como el calendario lee la tabla nueva, subir el código sin la migración rompe el calendario global y la semana de Hoy (como pasó con la 014 en la ficha).
- **Figuras (spec 004):** se extrae `drawSvgToPng` de `saveDrawing`. Lo cubren `figures.test.ts` y `figuras-tema.test.ts` (*Docker*).
- **`CalendarItem.type`:** un valor más; los sitios que lo recorren (`ver_calendario`, pantalla) no necesitan el tipo para pintarlo.
- **Cron de la mañana:** la línea «Contenido:» se arma ahora con vídeos y posts; el interruptor es el mismo.
- **Carga instantánea:** la lista va en una pantalla con `screenCache()`; `mutate()` ya la refresca. Claude guarda por MCP, que no refresca: la app lo ve al volver (`RefreshOnReturn`, más de 1 min fuera) o al abrir la pestaña.
- **Tests existentes:** `tests/unit/schemas.test.ts` (solo se amplía con un bloque nuevo: la lista de herramientas citadas por los mensajes de «Pedir a Claude» no cambia) y `tests/integ/rls.test.ts` (fila mínima).

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Claude guarda demasiados posts por iniciativa propia y la lista se llena | Media | Bajo | Guarda en silencio, avisa en el chat, el usuario borra con un toque; la descripción pide moderación y mirar `ver_posts_linkedin` antes |
| La imagen dibujada queda fea o con texto cortado | Media | Bajo | La descripción da tamaño, fuente y reglas; Claude la puede rehacer con el `id`; la ves antes de publicar |
| Solo hay una fuente (DejaVu Sans): el diseño es sobrio | Alta | Bajo | Se dice en la descripción; el dibujo puede usar colores y formas |
| El recordatorio llega por la mañana, no a la hora exacta | Alta | Bajo | Se avisa en el resumen de la mañana con la hora recomendada; fuera de alcance un aviso exacto (Vercel Hobby) |
| Se despliega el código antes que la migración | Baja | Alto | Orden de despliegue en la sección 6 y aviso en `ESTADO.md` |
| El texto copiado pierde saltos de línea al pegar en LinkedIn | Baja | Medio | Se guarda con `\n\n` normalizado y se copia el texto literal; se prueba a mano pegando en LinkedIn |
| Integración y e2e no se ejecutan (sin Docker, D-020) | Media | Medio | Se escriben siguiendo los tests vecinos; el unit y `tsc` corren en CI |

## 9. Requiere diseño
**No.** Es una pestaña más en Contenido con tarjetas hechas con las primitivas de siempre (`Section`/superficie, `Chip`, `ActionButton`, `CopyButton`, `EmptyState`). Lo único nuevo es la tarjeta del post (título, momento, imagen, texto y botones).

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 7/10 | Pedido por el usuario; convierte lo que habla con Claude en contenido listo para publicar |
| Impacto en el objetivo del proyecto | 6/10 | Amplía el módulo de Contenido con una segunda plataforma |
| Urgencia / desbloquea otras | 3/10 | No bloquea nada |
| **Importancia** (media) | **5,3/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **6/10** | Una tabla, imagen con el método de las figuras, dos herramientas, una pestaña y dos integraciones pequeñas (calendario y cron); ~4 tareas |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,5** | |

## 11. Decisiones pendientes
Ya decidido por el usuario (2026-12-13): va en una **pestaña «LinkedIn» de Contenido**; la **imagen la dibuja Claude**; la app **muestra el día y la hora y avisa**; el texto se copia **entero y con los párrafos separados**; Claude guarda **por iniciativa propia** a partir de lo que hablan.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión |
|---|----------|----------|---------------------------|----------|
| DP-1 | ¿Dónde se guarda? | (a) tabla propia `linkedin_posts`; (b) reutilizar `videos` | (a): `videos` tiene pipeline y fechas de vídeo que no aplican (alta) | (a) · Decidida por el planificador |
| DP-2 | ¿Claude puede editar un post ya guardado? | (a) sí, por `id` (la imagen se conserva si no manda otra); (b) solo crear | (a): para pedirle cambios desde el chat (alta) | (a) · Decidida por el planificador |
| DP-3 | ¿Avisa por push al guardar? | (a) no, guarda en silencio y avisa en el chat; (b) sí | (a): guarda por iniciativa propia y no debe llenar el móvil (media) | (a) · Decidida por el planificador |
| DP-4 | ¿Cuándo llega el recordatorio? | (a) en el resumen de la mañana del día, con la hora recomendada; (b) a la hora exacta | (a): el cron solo corre dos veces al día; (b) llegaría con horas de retraso (alta) | (a) · Decidida por el planificador |
| DP-5 | Un día pasado | (a) Claude no puede guardar un post con día pasado; (b) se permite | (a): una recomendación en el pasado no tiene sentido; el chip «Pasó el día» cubre los que se quedan sin publicar (media) | (a) · Decidida por el planificador |
| DP-6 | ¿La app marca el post como publicado o lo hace Claude? | (a) solo el usuario, en la app; (b) también Claude | (a): Claude no sabe si lo publicaste (alta) | (a) · Decidida por el planificador |
| DP-7 | ¿Un interruptor nuevo en Ajustes para el recordatorio? | (a) no, va bajo «Grabar o publicar hoy»; (b) sí | (a): es contenido que se publica hoy; evita más ajustes (media) | (a) · Decidida por el planificador |
