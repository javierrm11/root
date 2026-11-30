# Spec 001 — Pedir a Claude que valore una idea de proyecto

> Estado: implementada (migración aplicada en producción el 2026-11-30) · Fecha: 2026-11-29 · Backlog: #1 · Depende de: specs 002 y 003 (tests) · Rama: `feat/001-valorar-idea-claude`

## 1. Resumen

En Proyectos › Ideas, cada idea tendrá un botón «Pedir a Claude» que copia un mensaje para pegar en claude.ai. Claude lee la idea por MCP, escribe una valoración en Markdown (puntos fuertes, riesgos, competencia, cómo validarla y veredicto) y propone una nota del 1 al 10 para cada uno de los 7 criterios (`IDEA_CRITERIA`). La app enseña esa valoración y las notas de Claude junto a las del usuario, sin pisarlas, y tiene un botón «Aplicar notas de Claude» para copiarlas a la idea. Es para el dueño y para su pareja, cada uno con su cuenta y su conector. Es el primer punto del backlog: aprovecha el MCP que ya existe (fases 5 y 6) en el único módulo donde Claude todavía no participa.

## 2. Idea detallada

**Flujo principal**

1. El usuario abre Proyectos › Ideas y despliega una idea (`<details>`). En la fila de acciones (Ver proyecto / Convertir en proyecto · Editar · Borrar) aparece un `CopyButton` «Pedir a Claude».
2. Al pulsarlo se copia un mensaje que empieza por «Con root:», igual que los de `CLAUDE_PROMPTS`. Incluye el título de la idea y su `idea_id`, y le dice a Claude qué herramientas usar. Propuesta de texto (DP-1, DP-2 y DP-7):
   > Con root: valora mi idea de proyecto «{título}» (idea_id {id}). Léela con ver_idea y mira proyectos_y_finanzas para ver qué proyectos y clientes tengo. Quiero un análisis con puntos fuertes, riesgos, competencia, cómo validarla y un veredicto, y tu nota del 1 al 10 en cada uno de los 7 criterios. Guárdalo con guardar_valoracion_idea.
   El botón muestra «Copiado» durante 1,5 s (lo que ya hace `CopyButton`).
3. El usuario lo pega en claude.ai. Claude llama a `ver_idea` (solo lectura), opcionalmente a `proyectos_y_finanzas`, y después a `guardar_valoracion_idea` con el análisis en Markdown y las 7 notas.
4. Al guardar la valoración llega un aviso de tipo `claude` («Claude ha valorado tu idea «{título}»»). Se guarda en la campana y se manda por push si el tipo Claude está activo en Ajustes y no es de noche con «No molestar» activo. Al tocarlo se abre `/proyectos/ideas`.
5. En la tarjeta desplegada de la idea aparece el bloque **«Valoración de Claude»**:
   - la fecha de la valoración y la nota global de Claude (media ponderada de sus notas con `ideaScore`, formateada con `formatScore`);
   - el análisis pintado con `<Markdown>` (estilos `.md`), plegado en un `<details>` anidado «Valoración de Claude» (DP-8: B);
   - en cada fila de criterio, la nota de Claude junto a la del usuario (DP-8);
   - el botón «Aplicar notas de Claude», solo si alguna nota de Claude es distinta de la del usuario;
   - el `CopyButton` cambia su etiqueta a «Pedir otra valoración».
6. Al pulsar «Aplicar notas de Claude» y confirmar (DP-6), las 7 notas de la idea pasan a ser las de Claude. La nota de la idea, «Fuerte en: …» y el orden de la lista se recalculan. Título, descripción y proyecto enlazado no cambian, y la valoración sigue guardada.

**Flujos alternativos**

- **Idea nueva:** el formulario «Nueva idea» no lleva el botón, porque el mensaje necesita el id. El usuario guarda la idea, la despliega en la lista y pulsa «Pedir a Claude».
- **Volver a pedir valoración:** la nueva sustituye a la anterior (texto, notas y fecha). No hay historial (DP-4). `ver_idea` devuelve la valoración anterior para que Claude la tenga en cuenta.
- **La idea se edita después de valorarla:** si el título o la descripción han cambiado desde la valoración, el bloque muestra el texto «Has cambiado la idea después de esta valoración; pide otra a Claude si quieres que la tenga en cuenta» (DP-5). Cambiar solo las notas, o aplicar las de Claude, no lo activa.
- **Idea ya convertida en proyecto:** el botón también aparece (DP-13). La valoración se queda en la idea y no se copia al proyecto (DP-10).
- **Borrar la idea:** la valoración se borra con ella, porque va en la misma fila (DP-3).
- **Errores de la herramienta (los ve Claude, no la pantalla):**
  - id que no es un uuid, notas fuera de 1–10 o no enteras, falta algún criterio, análisis vacío o demasiado largo: la validación zod los rechaza y no se guarda nada;
  - id que no existe o que es de otro usuario: «Idea no encontrada». No se guarda nada y no sale ningún aviso.

**Permisos**

- Cada usuario solo ve y valora sus ideas: RLS por `user_id` sobre `ideas`, y las herramientas usan el cliente del contexto (`requireUser()` dentro de `runAsOwner` o `runAsUser`), nunca la clave secreta.
- Las dos herramientas nuevas aparecen en los conectores de los dos usuarios y en la lista de Ajustes (que sale sola de `MCP_TOOLS`). Para verlas en claude.ai hay que reconectar el conector.

**Mensajes de la interfaz (propuesta)**

- Botón: «Pedir a Claude» o «Pedir otra valoración»; «Aplicar notas de Claude».
- Confirmación: «¿Cambiar tus notas por las de Claude?».
- Error de la acción sin valoración: «Esta idea no tiene notas de Claude».
- Aviso: título «Claude ha valorado tu idea «{título}»»; texto «Nota de Claude: {n}. Ábrela en Ideas para leer el análisis.».

## 3. Criterios de aceptación

Hoy no hay framework de tests en el repo. La spec 002 (tests en toda la app: vitest, Playwright y Supabase local) se hace antes y da la base (DP-11). Cada CA se automatiza al nivel que indica la columna. «Estático» significa lint, `tsc` o una búsqueda en el código.

| Id | Dado | Cuando | Entonces | Nivel de test (unit/integ/e2e/a11y) |
|----|------|--------|----------|-------------------------------------|
| CA-1 | una idea guardada sin valoración | el usuario despliega su tarjeta en `/proyectos/ideas` | ve un botón «Pedir a Claude» en la misma fila que Editar y Borrar, y no ve ni el bloque «Valoración de Claude» ni el botón «Aplicar notas de Claude» | e2e |
| CA-2 | una idea con id `X` y título `T` | se genera su mensaje (`ideaReviewPrompt`) | el texto empieza por «Con root:», contiene `«T»`, contiene `idea_id X` y nombra `ver_idea`, `proyectos_y_finanzas` y `guardar_valoracion_idea` | unit |
| CA-3 | la tarjeta de la idea `X` desplegada | el usuario pulsa «Pedir a Claude» | el portapapeles contiene exactamente `ideaReviewPrompt` de esa idea y el botón muestra «Copiado» | e2e (solo Chromium: WebKit no deja leer el portapapeles) |
| CA-4 | el formulario «Nueva idea» abierto | se inspecciona el formulario | no contiene ningún botón «Pedir a Claude»; al guardar la idea, aparece en la lista y su tarjeta desplegada sí lo tiene | e2e |
| CA-5 | una idea propia con id `X` | Claude llama a `ver_idea` con `idea_id = X` | la respuesta incluye id, título, descripción, un objeto de notas con las 7 claves de `IDEA_CRITERIA` y sus valores, la lista de criterios con su nombre y su peso, la nota ponderada, si está convertida en proyecto y la valoración anterior (`null` si no hay) | integ |
| CA-6 | un uuid que no existe, o el id de una idea de otro usuario | se llama a `ver_idea` o a `guardar_valoracion_idea` con él | la herramienta devuelve `{ error: "Idea no encontrada" }`, la fila (si existe) no cambia y no se crea ninguna fila en `notifications` | integ |
| CA-7 | el esquema de entrada de `guardar_valoracion_idea` | se valida un `idea_id` que no es un uuid | la validación falla y `run` no se ejecuta | unit |
| CA-8 | el esquema de las notas | se valida un objeto con una nota de 0, de 11, de 7,5, o al que le falta un criterio | la validación falla en los cuatro casos; con 7 enteros entre 1 y 10, pasa | unit |
| CA-9 | el esquema del análisis | se valida un texto vacío, uno de solo espacios o uno de más de 20 000 caracteres (DP-9) | la validación falla en los tres casos | unit |
| CA-10 | una idea propia con título, descripción, 7 notas y `project_id` | se llama a `guardar_valoracion_idea` con una entrada válida | la fila guarda `claude_review` con el texto, `claude_scores` con las 7 notas y `claude_review_at` con la hora actual (±1 min); título, descripción, las 7 columnas del usuario y `project_id` no cambian | integ |
| CA-11 | el caso de CA-10 | termina la llamada | hay una fila nueva en `notifications` con `kind = 'claude'`, `url = '/proyectos/ideas'` y un título que contiene el título de la idea, y la herramienta devuelve un `mensaje` de éxito | integ |
| CA-12 | una idea que ya tiene valoración | se llama otra vez a `guardar_valoracion_idea` con otro texto y otras notas | la fila tiene solo el texto y las notas nuevos, y `claude_review_at` es posterior al anterior (sustituye, DP-4) | integ |
| CA-13 | una idea con valoración | el usuario despliega su tarjeta | ve el bloque «Valoración de Claude» con la fecha de la valoración, la nota global `formatScore(ideaScore(claude_scores))`, el análisis plegado en un `<details>` que, al abrirlo, se ve dentro de un contenedor `.md` (un `## Riesgos` sale como `<h2>`) y, en cada una de las 7 filas de criterio, la nota de Claude además de la del usuario | e2e |
| CA-14 | una idea con valoración cuyas notas de Claude son distintas de las suyas | se carga `/proyectos/ideas` | la nota de la fila plegada, «Fuerte en: …» y el orden de la lista se calculan solo con las notas del usuario | integ (orden de `getIdeas`) + e2e |
| CA-15 | una idea con notas de Claude distintas de las del usuario | el usuario pulsa «Aplicar notas de Claude» y acepta la confirmación | las 7 columnas de la idea son las de `claude_scores`; título, descripción, `project_id` y la valoración no cambian, y la nota de la fila es `formatScore(ideaScore(claude_scores))` | integ + e2e |
| CA-16 | el caso de CA-15 | el usuario cancela la confirmación (DP-6) | la idea no cambia | e2e |
| CA-17 | una idea cuyas 7 notas ya coinciden con las de Claude | el usuario despliega su tarjeta | no aparece el botón «Aplicar notas de Claude» | e2e |
| CA-18 | una idea sin valoración | se ejecuta directamente la acción `applyClaudeScores(id)` | devuelve `{ error: "Esta idea no tiene notas de Claude" }` y la idea no cambia | integ |
| CA-19 | una idea valorada a la que después se le cambia el título o la descripción con «Editar» (DP-5) | el usuario despliega su tarjeta | el bloque muestra «Has cambiado la idea después de esta valoración…» | unit (`isReviewStale`) + e2e |
| CA-20 | una idea valorada a la que después solo se le cambian notas, a mano o con «Aplicar notas de Claude» | el usuario despliega su tarjeta | no aparece el texto de valoración desactualizada | unit (`isReviewStale`) |
| CA-21 | una idea valorada y sin convertir | el usuario pulsa «Convertir en proyecto» | el proyecto creado tiene nombre y descripción de la idea y nada de la valoración; la idea conserva `claude_review`, `claude_scores` y `claude_review_at` (DP-10) | integ |
| CA-22 | la migración nueva aplicada | se intenta guardar una fila de `ideas` con `claude_review` pero sin `claude_scores` o sin `claude_review_at`, o con `claude_scores` que no es un objeto JSON | Postgres rechaza la escritura con una violación de `check` | integ |
| CA-23 | la sesión del usuario B | B abre `/proyectos/ideas` | no ve las ideas ni las valoraciones de A (RLS existente sobre `ideas`) | integ |
| CA-24 | la app desplegada | se abre Ajustes | la lista de herramientas MCP incluye `ver_idea` y `guardar_valoracion_idea` con su descripción | e2e |
| CA-25 | el bloque de valoración pintado | se revisa la accesibilidad | los botones nuevos tienen un nombre accesible igual a su texto, la nota de Claude de cada criterio tiene un nombre accesible del tipo «Nota de Claude: 5», y el aviso de desactualizada es texto (no depende solo del color) | a11y (axe de la spec 002: fallan las `critical`) |
| CA-26 | los archivos que cambia esta spec | se ejecutan `npm run lint`, `npx tsc --noEmit` y `npm run build`, y se buscan colores hex en las clases | los tres comandos terminan sin errores y no aparece ningún color hex nuevo | estático |

## 4. Fuera de alcance

- Herramientas MCP para que Claude **cree, edite o borre ideas**, o cambie el título, la descripción o las notas del usuario (decisión del usuario: solo valora).
- Valorar ideas con Gemini, o cualquier botón de Gemini en las ideas.
- Historial de valoraciones (se guarda solo la última).
- Copiar la valoración al proyecto al convertir la idea.
- Aplicar solo algunas notas (criterio a criterio), editar a mano el análisis de Claude o borrar solo la valoración.
- Indicadores de «valorada» en la fila plegada, ordenar o filtrar por la nota de Claude.
- Enlace directo desde el aviso a una idea concreta (ancla o tarjeta abierta): el aviso abre `/proyectos/ideas`.
- Cambiar los criterios, sus pesos o la fórmula de `ideaScore`.
- Hacer que las escrituras por MCP invaliden la caché de pantallas (es un cambio general de `mutate()`, no de esta feature).
- Mover `CLAUDE_PROMPTS` de `features/estudios/logic.ts` a un sitio común.
- Las ideas de vídeo de Contenido (TikTok): siguen sin puntuación, por decisión del usuario.
- Montar el framework de tests: es la spec 002, que se hace antes (DP-11).

## 5. Cómo se implementaría

- **Enfoque:** tres columnas nuevas en `ideas` para la última valoración (más una huella si se acepta DP-5), dos herramientas MCP (una de lectura y otra de escritura), una Server Action para aplicar las notas y un bloque nuevo dentro de la tarjeta de idea. Se sigue el patrón de la guía de tipo de ejercicio (`guardar_guia` → `saveGuide` → `<Markdown>`) y el aviso de `crear_practica`.
- **Backend:**
  - `supabase/migrations/20261130000000_valoracion_ideas.sql` (nombre en DP-12): columnas y `check` (sección 6).
  - `src/features/proyectos/queries.ts`: `getIdea(id)`, que lee una idea con su nota (`ideaScore`) y devuelve `null` si no existe o no es suya. La usan `ver_idea` y la herramienta de guardar. `getIdeas()` sigue con `select("*")`, así que trae las columnas nuevas.
  - `src/features/proyectos/actions.ts`:
    - `saveIdeaReview(ideaId, review, scores)` con `mutate()`. Valida otra vez con el esquema zod, porque una Server Action se puede llamar desde el navegador. Guarda las columnas con `claude_review_at = now` (y la huella de DP-5). Usa `.update(…).eq("id", ideaId).select("id")` y devuelve `invalid("Idea no encontrada")` si no se actualiza ninguna fila: con RLS, un id ajeno no da error, solo 0 filas.
    - `applyClaudeScores(ideaId)` con `mutate()`. Lee `claude_scores` y lo pasa por el esquema. Si no hay notas devuelve `invalid("Esta idea no tiene notas de Claude")`, y si las hay, actualiza solo las 7 columnas.
  - `src/features/mcp/tools.ts`:
    - `ver_idea({ idea_id })` devuelve la idea, sus criterios (`IDEA_CRITERIA`: clave, nombre, peso) y la valoración anterior.
    - `guardar_valoracion_idea({ idea_id, valoracion, notas })` comprueba que la idea existe (`getIdea`), llama a `saveIdeaReview` y, si ha ido bien, a `notify(supabase, { kind: "claude", title, body, url: "/proyectos/ideas" })`.
    - Las descripciones explican las secciones del Markdown y que en «Poca competencia» y «MVP rápido» un 10 es lo bueno.
- **Frontend:**
  - `src/app/(app)/proyectos/(tabs)/ideas/page.tsx`: el `CopyButton` en la fila de acciones, el bloque «Valoración de Claude», la nota de Claude en cada fila de criterio y el `ActionButton` «Aplicar notas de Claude» con `confirm`. Sigue siendo un Server Component con `"use cache: private"` + `screenCache()`; `<Markdown>` se pinta en el servidor.
  - Si el bloque crece, se puede sacar a `src/features/proyectos/components/idea-review.tsx`, que es un Server Component.
  - `src/features/proyectos/logic.ts` (puro):
    - `ideaReviewPrompt({ id, title })`;
    - `isReviewStale(idea)` (DP-5);
    - `sameScores(a, b)`, para ocultar el botón de aplicar.
  - Solo se usan tokens y primitivas existentes (`Chip`, `ProgressBar`, `Markdown`, `CopyButton`, `ActionButton`); nada de colores hex.
- **Shared:**
  - `src/features/proyectos/review.ts` (sin `server-only`, para poder probarlo en unit; ojo: `estudios/practice.ts` sí lo lleva, y en los tests se usa el stub de la spec 002):
    - `IdeaScoresInput`: un `z.object` creado a partir de `IDEA_CRITERIA`, con `z.number().int().min(1).max(10)` en cada clave, todas obligatorias y cada una descrita con su nombre;
    - `IdeaReviewText`: `z.string().trim().min(1).max(20000)`;
    - `parseClaudeScores(json)`, que devuelve `Record<IdeaCriterion, number> | null`.
  - `src/lib/types.ts`: se añaden a `Idea` los campos `claude_review: string | null`, `claude_scores: Record<IdeaCriterion, number> | null`, `claude_review_at: string | null` y, si se acepta DP-5, `claude_review_basis: string | null`.
  - `CLAUDE.md`: actualizar las secciones Proyectos, MCP y la lista de migraciones.
- **Alternativas descartadas:**
  - *Meter título, descripción y notas en el mensaje copiado, sin herramienta de lectura.* Las descripciones largas o con comillas rompen el mensaje, y Claude no vería la valoración anterior (ver DP-1).
  - *Tabla aparte `idea_reviews`.* Solo tiene sentido con historial, que queda fuera de alcance; además obliga a un join y a montar otra tabla con `setup_owned_table` (ver DP-3).
  - *Que Claude escriba directamente en las 7 columnas del usuario.* Contradice lo que ha pedido el usuario: no sobrescribirlas sin que él lo aplique.
  - *Ampliar `proyectos_y_finanzas` para que devuelva todas las ideas.* Le da a Claude datos de más para valorar una sola idea y engorda una herramienta de uso general (ver DP-1).

## 6. Cambios en datos y API

- **Base de datos:** migración nueva (sin editar `…_fase2.sql`):
  ```sql
  alter table public.ideas
    add column claude_review       text check (char_length(claude_review) <= 20000),
    add column claude_scores       jsonb check (jsonb_typeof(claude_scores) = 'object'),
    add column claude_review_at    timestamptz,
    add column claude_review_basis text, -- solo si se acepta DP-5: título y descripción en el momento de valorar
    add constraint ideas_claude_review_all_or_none check (
      (claude_review is null) = (claude_scores is null)
      and (claude_review is null) = (claude_review_at is null)
    );
  ```
  - Sin índices nuevos: se lee por `id` o con todas las ideas del usuario.
  - RLS: la política de propietario que ya tiene `ideas` cubre las columnas nuevas.
  - Datos existentes: todas las ideas quedan con las columnas a `null` (sin valoración); no hace falta migrar datos.
  - Las claves y el rango de `claude_scores` (1–10) los valida zod en la app, no Postgres (es el trade-off de DP-3).
- **API:**
  - MCP, nueva `ver_idea`:
    - entrada `{ idea_id: uuid }`;
    - salida `{ id, titulo, descripcion, notas: Record<criterio, 1–10>, criterios: [{ clave, nombre, peso }], nota, convertida_en_proyecto: boolean, valoracion_anterior: { texto, notas, fecha } | null }`, o `{ error }`.
  - MCP, nueva `guardar_valoracion_idea`:
    - entrada `{ idea_id: uuid, valoracion: string (1–20 000), notas: { pain, market, monetization, competition, speed, fit, advantage: entero 1–10 } }`;
    - salida `{ mensaje }` o `{ error }`.
  - Server Actions nuevas: `saveIdeaReview(ideaId, review, scores)` y `applyClaudeScores(ideaId)`, las dos con salida `ActionResult`.
  - No rompe a ningún cliente: no cambia ninguna herramienta ni acción existente. Los conectores de claude.ai tienen que reconectarse para ver las herramientas nuevas.

## 7. Choques con la app actual

El repo no tiene `docs/decisiones.md`, `docs/stack.md` ni `DESIGN.md`, así que las referencias son a secciones de `CLAUDE.md`.

- **«Decisiones tomadas con el usuario» (IA: Gemini dentro de la app y MCP para Claude):** encaja. La valoración es solo de Claude, igual que las guías y las tandas («Estudiar con Claude»: el usuario no quiere botones de Gemini ahí). No se contradice ninguna decisión.
- **«Contenido»: «Sin métricas ni puntuación de ideas».** Se refiere a las ideas de vídeo de TikTok (`content_ideas`), no a las de proyecto. No hay choque, pero hay que evitar confundirlas.
- **«Proyectos»: ideas con 7 criterios y `ideaScore`.** No cambia. Las notas de Claude no cuentan en la nota ni en el orden hasta que el usuario las aplica (CA-14).
- **«Base de datos»: «una migración por fase».** Esta feature no es una fase: hay que elegir el nombre (DP-12) y actualizar la lista de migraciones de `CLAUDE.md`.
- **«Estudiar con Claude» y `CLAUDE_PROMPTS`:** los mensajes «Pedir a Claude» viven hoy en `features/estudios/logic.ts`. Uno de proyectos en `features/proyectos/logic.ts` reparte los mensajes en dos sitios (DP-7).
- **«Carga instantánea» y `mutate()`:** desde el MCP, `mutate()` no llama a `updateTag` ni a `refresh()` (`ownerContext()` en `src/lib/supabase/owner.ts`). La valoración puede no verse hasta que salte `RefreshOnReturn` (más de 1 min fuera) o caduque la caché de 5 min. Pasa lo mismo con `guardar_guia`, así que no es una regresión, pero el usuario lo va a notar (Riesgos).
- **«Estudiar con Claude»: la pantalla nunca lee `content_md` porque puede ser muy largo.** `getIdeas()` usa `select("*")` y traerá `claude_review` (hasta 20 000 caracteres) de todas las ideas. Con pocas ideas no importa; si molesta, se seleccionan columnas concretas (Riesgos).
- **«MCP»: herramientas compartidas.** `MCP_TOOLS` es común a todos los conectores: las dos herramientas les llegan al dueño y a su pareja, y Ajustes las lista solas. Es lo que se quiere, porque cada uno valora sus propias ideas.
- **«Diseño» (zonas táctiles de 44 px o más):** los botones de la fila de acciones de Ideas ya miden menos (`h-9`, `min-h-8`). Los nuevos deberían seguir la regla de 44 px aunque desentonen un poco, o seguir el estilo de la fila; se recomienda la regla (va con DP-8).
- **Regresiones posibles:** la pantalla Ideas (orden, nota y formulario Editar), `convertIdea` y `saveIdea`, que no deben tocar las columnas nuevas. Como no hay tests, solo las cubren lint, tsc, build y una prueba a mano.

## 8. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Tras guardar por MCP, la pantalla Ideas enseña la versión vieja (caché del navegador de 5 min; `mutate` no invalida en el contexto MCP) | Alta | Medio | Pasa igual con `guardar_guia`. `RefreshOnReturn` recarga al volver tras más de 1 min en claude.ai. Se puede documentar en la descripción de la herramienta o en el aviso («si no lo ves, desliza para recargar»). El arreglo general queda fuera de alcance |
| El conector de claude.ai no muestra las herramientas nuevas hasta reconectarlo, y Claude responde que no existe `guardar_valoracion_idea` | Alta | Bajo | Avisar al usuario en el cierre de la tarea; Ajustes ya lista las herramientas |
| Una actualización con RLS sobre un id ajeno o inexistente no da error (0 filas) y la herramienta diría «guardado» y mandaría el aviso | Media | Medio | `getIdea()` antes de escribir, `.select("id")` en la actualización, comprobar que hay fila y no avisar si no la hay (CA-6) |
| Claude manda notas con decimales, en otra escala o con claves en español, y la validación las rechaza | Media | Bajo | Esquema descrito por criterio (nombre y rango), `ver_idea` devuelve las claves exactas y el error de zod le dice a Claude qué corregir |
| Claude interpreta al revés «Poca competencia» o «MVP rápido» (10 = mucha competencia) | Media | Medio | La descripción de la herramienta y `ver_idea` dicen el sentido de cada criterio |
| «Aplicar notas» pisa por error las notas del usuario y no se puede deshacer | Baja | Medio | Confirmación (DP-6). La valoración se queda guardada; las notas anteriores del usuario se pierden (no hay historial) |
| `claude_scores` en jsonb sin validar en la base de datos acaba con datos inválidos si alguien escribe sin pasar por la acción | Baja | Bajo | Solo se escribe desde `saveIdeaReview` (zod); `parseClaudeScores` devuelve `null` ante datos raros y entonces la pantalla no enseña las notas de Claude |
| La fecha de la valoración se pinta con el día UTC (`slice(0,10)` de un timestamptz, el mismo patrón que `guide_at`) y sale el día anterior o el siguiente cerca de medianoche | Media | Bajo | Usar un helper de `lib/dates.ts` con `APP_TIMEZONE` si existe; si no, mantener el patrón de `guide_at` y aceptarlo |
| La lista de Ideas se hace pesada al traer `claude_review` de todas las ideas | Baja | Bajo | Límite de 20 000 caracteres. Si crece, seleccionar columnas o cargar el análisis aparte |
| Si la spec 002 se retrasa, la 001 queda bloqueada o se construye sin tests | Media | Medio | DP-11: la 002 va primero; la 001 no empieza su build hasta que la 002 esté integrada |
| Se entregan a Claude datos de proyectos y clientes (`proyectos_y_finanzas`) para valorar el encaje | Baja | Bajo | Ya pasa hoy con esa herramienta, en la cuenta del propio usuario; solo se llama si el mensaje lo pide (DP-2) |

## 9. Requiere diseño

**no**: no hay pantallas nuevas ni cambia el layout de la pantalla Ideas. Se añade un bloque dentro de la tarjeta desplegada que ya existe, hecho con primitivas y estilos que ya están (`<Markdown>` con `.md`, `CopyButton`, `ActionButton`, `Chip`, tokens de «Widgets suaves») y con el mismo patrón visual que «Cómo se resuelve» en el tipo de ejercicio. El único cambio de forma es la nota de Claude en cada fila de criterio (una columna estrecha más en el grid `minmax(0,1fr)_96px_22px`). Con DP-8 resuelta (B: análisis plegado), solo habría que pasar por diseño si en un iPhone de 375 px la fila no cabe, habría que pasar por `/factory:diseno pantalla 001`.

## 10. Puntuación

| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 6/10 | Lo ha pedido él y le ahorra copiar la idea a mano en claude.ai, pero es una ayuda para decidir, no un flujo diario |
| Impacto en el objetivo del proyecto | 5/10 | Refuerza el freelance y la integración con Claude, que son pilares de la app, en un módulo secundario (Ideas) |
| Urgencia / desbloquea otras | 3/10 | No bloquea nada; como mucho deja un patrón para futuros «Pedir a Claude» fuera de Estudios |
| **Importancia** (media) | **4,7/10** | (6 + 5 + 3) / 3 |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **7/10** | Alrededor de un día: una migración pequeña, dos herramientas y dos acciones siguiendo patrones que ya existen, y un bloque de UI. Los tests usan la base de la spec 002 (DP-11) |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,4** | (4,67 × 2 + 7) / 3 = 5,44 |

## 11. Decisiones pendientes

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Cómo lee Claude la idea? | **A)** Herramienta nueva de solo lectura `ver_idea(idea_id)`. Pros: datos siempre al día, ve la valoración anterior y el sentido de cada criterio, y el mensaje es corto. Contras: una herramienta más y hay que reconectar. **B)** El mensaje copiado lleva título, descripción y notas. Pros: ninguna herramienta de lectura. Contras: se rompe con descripciones largas o con comillas, y no ve la valoración anterior. **C)** Que `proyectos_y_finanzas` devuelva también las ideas. Pros: no hay herramienta nueva. Contras: le pasa a Claude todas las ideas para valorar una y engorda una herramienta general | A (alta). Es de solo lectura, así que no choca con «no se añade herramienta para crear ideas» | A: `ver_idea` |
| DP-2 | ¿Qué contexto del usuario usa Claude para valorar el encaje y la ventaja propia? | **A)** El mensaje le pide llamar a `proyectos_y_finanzas`, que ya existe. Pros: sin código nuevo. Contras: depende de que Claude la llame. **B)** `ver_idea` incluye un resumen de proyectos, clientes y €/hora. Pros: siempre lo tiene. Contras: duplica datos y mezcla responsabilidades. **C)** Ningún contexto | A (media) | A: el mensaje pide `proyectos_y_finanzas` |
| DP-3 | ¿Dónde y cómo se guarda la valoración? | **A)** Columnas en `ideas`: `claude_review text`, `claude_scores jsonb` y `claude_review_at timestamptz`. Pros: simple, no hay join y se borra con la idea; si cambian los criterios, no hace falta migración. Contras: el rango 1–10 lo valida zod, no la base de datos. **B)** Columnas en `ideas`, con 7 columnas `claude_pain…claude_advantage smallint null check 1–10`. Pros: la base de datos garantiza el rango. Contras: 7 columnas más, y cada criterio nuevo pide migración. **C)** Tabla `idea_reviews`. Pros: permite historial. Contras: más piezas para algo que no se pide | A (media). B también es razonable si prefieres que la base de datos lo valide | A: columnas en `ideas`, notas en jsonb |
| DP-4 | Si se vuelve a pedir la valoración, ¿qué pasa con la anterior? | **A)** Se sustituye y se guarda la fecha. **B)** Se guarda el historial | A (alta) | A: se sustituye |
| DP-5 | ¿Se avisa de que la valoración está desactualizada cuando la idea cambia después? (`ideas` no tiene `updated_at`) | **A)** Guardar en `claude_review_basis` el título y la descripción del momento de la valoración y compararlos con los actuales (`isReviewStale`, pura). Pros: solo salta si cambia lo que Claude leyó; aplicar notas no lo activa; no toca `saveIdea`. Contras: una columna que duplica texto. **B)** Columna `edited_at` que pone `saveIdea`, comparada con `claude_review_at`. Pros: genérico. Contras: también salta si solo se tocan las notas, o hay que leer la fila antes para compararla. **C)** No avisar | A (media) | A: huella en `claude_review_basis` |
| DP-6 | ¿«Aplicar notas de Claude» pide confirmación? | **A)** Sí, con `confirm` de `ActionButton`. Pros: evita pisar las notas por error (no hay deshacer). Contras: un toque más. **B)** No | A (media) | A: con confirmación |
| DP-7 | ¿Dónde va el mensaje «Pedir a Claude» de las ideas? | **A)** `ideaReviewPrompt` en `features/proyectos/logic.ts`. Pros: cada módulo con lo suyo, sin tocar Estudios. Contras: los mensajes quedan en dos sitios. **B)** Añadirlo a `CLAUDE_PROMPTS` en `estudios/logic.ts`. Contras: Proyectos dependería de Estudios. **C)** Mover `CLAUDE_PROMPTS` a `lib/` común. Contras: es una refactorización fuera de alcance | A (media) | A: `ideaReviewPrompt` en `features/proyectos/logic.ts` |
| DP-8 | ¿Cómo se ven las notas de Claude y el análisis? | **A)** Nota de Claude en cada fila de criterio (p. ej. «Claude 5», en un chip) y el análisis visible en el bloque, dentro de la tarjeta desplegada. **B)** Igual, pero con el análisis plegado en un `<details>` anidado («Ver análisis»). Pros: la lista no se alarga. Contras: un toque más. **C)** Notas de Claude en una lista aparte dentro del bloque. Contras: cuesta compararlas con las tuyas | A (media). Si el análisis suele ser largo, B | B: chip en cada criterio + análisis plegado |
| DP-9 | Longitud máxima del análisis | 10 000 · **20 000** · sin límite | 20 000 caracteres (media). Da para las 5 secciones con detalle sin cargar demasiado la lista | 20 000 |
| DP-10 | Al convertir una idea valorada en proyecto, ¿se copia la valoración? | **A)** No: se queda en la idea. **B)** Copiarla a la descripción del proyecto | A (alta). Es lo que hace hoy `convertIdea` (solo título y descripción) | A: no se copia |
| DP-11 | ¿Cómo se verifican los criterios de aceptación si no hay framework de tests? | **A)** Meter **vitest** solo para la lógica pura y los esquemas zod (CA-2, 7, 8, 9, 14, 19, 20), en una tarea previa, y probar el resto a mano con una lista. **B)** Solo lint, tsc, build y una prueba a mano. **C)** vitest más Playwright (e2e) y un Supabase de pruebas para los de integración | A (media). C es lo ideal, pero es un proyecto por sí mismo y conviene que tenga su propia spec | C, en spec aparte: la **spec 002 «Tests en toda la app»** (vitest, Playwright y Supabase local) se hace **antes**; la 001 se construye con esa base y sus CA se automatizan al nivel indicado |
| DP-12 | Nombre de la migración (la convención es «una por fase») | **A)** Descriptivo: `20261130000000_valoracion_ideas.sql`. **B)** `20261130000000_fase9.sql` | A (media). Esto es una feature, no una fase; hay que actualizar la lista de `CLAUDE.md` | A: `20261130000000_valoracion_ideas.sql` |
| DP-13 | ¿Las ideas ya convertidas en proyecto también tienen «Pedir a Claude»? | **A)** Sí, en todas las ideas. **B)** Solo en las que no se han convertido | A (media). Dijiste «en cada idea», y valorar a posteriori puede servir | A: en todas |
