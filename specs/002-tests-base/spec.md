# Spec 002 — Tests, la base: vitest, Supabase local y Playwright

> Estado: implementada (CI en verde; falta la comprobación en rojo de CA-64) · Fecha: 2026-11-29 · Backlog: #2 · Rama: `feat/002-tests-base` · Bloquea a: specs 003 y 001

## 1. Resumen

El repo no tiene ni un test. Esta spec monta las tres capas: **unit** con vitest (sin red), **integración** con vitest contra un **Supabase local** en Docker, y **e2e** con Playwright contra `next build && next start`. Con esa base escribe los tests unitarios de toda la lógica pura, los de RLS de todas las tablas y de Storage, los de las Server Actions, el servidor MCP y el cron, y un e2e de login con un smoke de las pantallas principales. Todo corre en local y en GitHub Actions. Es para el dueño (y los agentes que programan por él): protege la separación de datos entre él y su pareja, y es la base sobre la que se escriben la spec 003 (flujos por módulo) y la 001 (valorar ideas con Claude), que van después (D-007, D-008).

## 2. Idea detallada

Aquí el «usuario» es quien desarrolla: el dueño o un agente de la fábrica. La app no cambia de comportamiento.

**Flujo principal (en local, Windows 10 con Docker Desktop arrancado)**

1. `npm install` instala las dependencias de desarrollo nuevas (DP-17), entre ellas la CLI de Supabase fijada en `package.json`, así que `npx supabase` usa siempre la misma versión.
2. `npm run db:start` ejecuta `supabase start`: levanta Postgres, Auth, Storage y la API en Docker y aplica las 8 migraciones de `supabase/migrations/` desde cero. La primera vez descarga imágenes y tarda varios minutos.
3. `npm run test:env` escribe `.env.test` con la URL y las claves del Supabase local (y valores fijos de prueba para el resto de variables) y crea los usuarios de prueba (DP-10).
4. `npm run test:unit` corre los tests unitarios: rápidos, sin Docker y sin red.
5. `npm run test:integ` corre los de integración contra el Supabase local: RLS, Storage, catálogos frente a los enums, Server Actions, MCP y cron.
6. `npm run test:e2e` construye la app con el entorno de test, la arranca con `next start` en el puerto 3100 y corre Playwright en un proyecto de móvil (iPhone) y otro de escritorio.
7. `npm test` y `npm run test:all` agrupan lo anterior (qué incluye cada uno: DP-15).

**Flujo en GitHub Actions**

- En cada push y en cada pull request corre un workflow con lint, `tsc`, unit, integración (con Supabase levantado en el runner) y build. Los e2e dependen de DP-2.
- El workflow no usa ningún secreto: todo va contra el Supabase local del runner.

**Flujos alternativos y mensajes**

- **El `.env` apunta a producción** (es lo normal: el `.env` real tiene las claves de producción). Los tests no leen nunca `.env`: cargan solo `.env.test`. Antes de ejecutar nada, una guardia comprueba que la URL de Supabase es `localhost` o `127.0.0.1` y que Gemini y push van sin clave. Si no, el proceso se para con un mensaje que contiene «no es un Supabase local» (o «Gemini y push deben ir sin clave en test») y no se ejecuta ningún test.
- **El servidor de los e2e.** `next start` carga `.env` por su cuenta, pero no pisa las variables que ya existen en `process.env` (comprobado en `@next/env`: usa `hasOwnProperty`). Por eso Playwright arranca el servidor pasándole **todas** las claves de `.env.example`, aunque sea vacías, con los valores de `.env.test`. El build de e2e va a una carpeta propia (DP-16), así que nunca se mezcla con un build hecho con el `.env` de producción.
- **Supabase local parado.** `test:integ` y `test:e2e` fallan en pocos segundos con «Supabase local no responde en http://127.0.0.1:54321: arráncalo con npm run db:start».
- **Falta `.env.test`.** Fallan con «Falta .env.test: ejecuta npm run test:env».
- **Una migración no aplica en limpio.** `db:start` falla y lo dice la CLI. Qué se hace entonces está en DP-14, porque CLAUDE.md prohíbe editar migraciones ya aplicadas.

**Qué se prueba (resumen; el detalle está en los CA)**

- **Unit:** todo lo puro con reglas de negocio:
  - `features/estudios/logic.ts`, `proyectos/logic.ts`, `gym/logic.ts` y `contenido/logic.ts`;
  - `lib/dates.ts` (Europe/Madrid y cambios de hora), `lib/format.ts`, `lib/collections.ts` y `lib/form.ts` (con `uploadedFile`);
  - los esquemas zod de `plan.ts` y `practice.ts`, y una comprobación general de `MCP_TOOLS`.
- **Qué no se prueba en unit (criterio):**
  - constantes sin lógica, salvo los ciclos de estado (`NEXT_*`) y los catálogos frente a Postgres;
  - funciones de una línea sin ramas (`capitalize`, `formatTime`, `formatShortMonth`, `toOptions`, `keysOf`), que ya se cubren de forma indirecta;
  - los textos de `CLAUDE_PROMPTS`, salvo que las herramientas que citan existan;
  - los componentes de React (ni Testing Library ni tests de componentes);
  - las consultas de `queries.ts` (se cubren en integración, a través de las acciones, el MCP y el cron);
  - las llamadas reales a Gemini y a web-push.
- **Integración:**
  - RLS de las **37 tablas** que hoy usan `private.owned`, con una lista sacada de la base de datos y no escrita a mano. Son:
    - fase 1: subjects, topics, topic_contents, study_files, exams, flashcards, education, agenda_items, habits, habit_logs, inbox_items;
    - fase 2: clients, projects, project_features, time_entries, ideas, invoices, expenses;
    - fase 3: content_ideas, videos, publish_windows;
    - fase 4: exercises, routines, routine_exercises, workouts, workout_sets, body_metrics, progress_photos, goals;
    - fase 5: settings, push_subscriptions, weekly_reviews;
    - fase 6: exercise_types, practice_sets, practice_items;
    - fase 7: study_tasks, notifications.
  - Storage, catálogos frente a los enums, Server Actions (a través de `runAsUser`, sin mockear `next/headers`), MCP y cron.
- **e2e:**
  - login correcto e incorrecto, redirección a `/login` sin sesión y desde `/login` con sesión;
  - smoke de Hoy, Estudios, Proyectos, Contenido y Gym (las 5 entradas de `nav-config.ts`) y de `/calendario`, en móvil y escritorio;
  - un helper para sembrar datos (lo necesitan la 003 y la 001);
  - las rutas `/api` contra el servidor real.
  - **Ambigüedad del brief:** dice «Hoy y las 5 de módulo», pero la navegación tiene 5 entradas contando Hoy. Se propone añadir `/calendario` porque lee de todos los módulos. Si se quería otra pantalla, se cambia aquí.

**Usuarios de prueba**

- **Dueño** (`ROOT_EMAIL` de `.env.test`, p. ej. `dueno@root.test`, con contraseña): el conector MCP con `MCP_SECRET` y `runAsOwner` entran como él. Es el usuario «A» de los e2e.
- **Pareja** (`pareja@root.test`): su conector usa `settings.mcp_secret`, de 48 caracteres hexadecimales (lo exige `emailForMcpSecret`). Es el usuario «B» de los e2e.
- En integración, cada archivo de test crea sus propios usuarios desechables y los borra al terminar (DP-5). El `on delete cascade` de `user_id` borra todas sus filas; sus objetos de Storage se borran a mano en el helper.
- Los usuarios se crean con la API de administración (`auth.admin.createUser`, con el email ya confirmado), no con SQL en `seed.sql`, que depende del esquema interno de `auth`.

**Permisos y seguridad**

- Los tests no tocan producción en ningún caso (guardia, CA-2 a CA-5).
- CI no tiene acceso a ningún secreto.
- `playwright/.auth/` guarda sesiones (tokens) y va en `.gitignore`.

## 3. Criterios de aceptación

«Estático» significa lint, `tsc`, una búsqueda en el código o la inspección de un archivo de configuración. Cada fila de RLS (CA-32 a CA-34) se ejecuta una vez por tabla.

| Id | Dado | Cuando | Entonces | Nivel de test (unit/integ/e2e/a11y) |
|----|------|--------|----------|-------------------------------------|
| **Infraestructura y guardia** | | | | |
| CA-1 | Docker parado y sin `.env.test` | se ejecuta `npm run test:unit` | termina con código 0 tras ejecutar todos los tests unitarios; en CI, el job de unit no arranca Supabase y pasa | unit (CI) |
| CA-2 | la función de guardia (`assertLocalTestEnv`) | recibe como `NEXT_PUBLIC_SUPABASE_URL` `https://abcd.supabase.co`, `http://localhost.evil.com:54321`, `http://192.168.1.10:54321` o una cadena vacía | lanza un error cuyo mensaje contiene «no es un Supabase local»; con `http://127.0.0.1:54321` o `http://localhost:54321` no lanza | unit |
| CA-3 | un `.env.test` cargado con `GEMINI_API_KEY` o `VAPID_PRIVATE_KEY` no vacías | se pasa por la guardia (antes de ejecutar ningún test) | lanza un error que contiene «Gemini y push deben ir sin clave en test». Las claves VAPID falsas que ponen los tests de push (CA-50, CA-53) se fijan después de la guardia, dentro del propio test y con `web-push` simulado | unit |
| CA-4 | un `.env` con `NEXT_PUBLIC_SUPABASE_URL=https://prod.supabase.co` y `GEMINI_API_KEY=x`, y un `.env.test` con la URL local y sin `GEMINI_API_KEY` | el cargador de entorno de test lee las variables | la URL es la de `.env.test` y `GEMINI_API_KEY` es `""`: no se hereda ningún valor de `.env` | unit |
| CA-5 | `.env.example` y `.env.test` | se construye el entorno del servidor de Playwright (`testServerEnv()`) | el objeto tiene **todas** las claves de `.env.example` definidas (vacías si no están en `.env.test`) y pasa la guardia de CA-2 y CA-3 | unit |
| CA-6 | `globalSetup` de integración y de e2e con una URL de Supabase que no es local | arranca `npm run test:integ` o `npm run test:e2e` | el proceso termina con código distinto de 0, se ejecutan 0 tests y la salida contiene «no es un Supabase local» | unit (llamando al `globalSetup` con ese entorno) |
| CA-7 | Docker sin contenedores de Supabase | se ejecutan `npm run db:start` y después `npm run db:reset` | los dos terminan con código 0; las 8 migraciones se aplican en orden y existen las 37 tablas de la sección 2 y el bucket `files` con `public = false` | integ |
| CA-8 | Supabase local parado y `.env.test` presente | se ejecuta `npm run test:integ` | termina en menos de 15 s con código distinto de 0 y el mensaje «Supabase local no responde en … arráncalo con npm run db:start» | integ (manual una vez; queda documentado) |
| CA-9 | Supabase local arrancado | se ejecuta `npm run test:env` dos veces seguidas | las dos terminan con código 0; `.env.test` tiene URL local, clave publicable, clave secreta, `ROOT_EMAIL`, `ROOT_PASSWORD`, `MCP_SECRET`, `CRON_SECRET` y `GEMINI_API_KEY`/VAPID vacías; en Auth existen exactamente un usuario `dueno@root.test` y uno `pareja@root.test`, y la pareja tiene un `settings.mcp_secret` de 48 caracteres hexadecimales | integ |
| CA-10 | el stub de `server-only` en vitest (DP-1) | un test unitario importa `features/estudios/plan.ts`, `features/estudios/practice.ts` y `features/mcp/tools.ts` | la importación no lanza | unit |
| CA-11 | `MCP_TOOLS` | se recorre la lista | los nombres son únicos y cumplen `^[a-z_]+$`, todas las descripciones tienen texto y cada `input` es un `z.object` | unit |
| CA-12 | `CLAUDE_PROMPTS` (plan, types, guide y practice, con un contexto de ejemplo) | se buscan en sus textos los nombres de herramienta que contienen guion bajo | cada uno (`ver_calendario`, `crear_plan_estudio`, `leer_archivo`, `guardar_tipos_ejercicio`, `guardar_guia`, `resultados_practica`, `crear_practica`) existe en `MCP_TOOLS` | unit |
| **Unit: Estudios** | | | | |
| CA-13 | temas con dominio `[0, 0]` (10 días de estudio: 15 h a 2 h/día más 2 de repaso) y un examen el `2026-12-20` | se llama a `startAdvice(hoy, "2026-12-20", [0, 0])` con hoy `2026-11-29`, `2026-12-10`, `2026-12-15` y `2026-12-21` | devuelve, en orden: un texto que empieza por «Empieza antes del» y acaba en «· 10 días de estudio»; «Empieza hoy · 10 días de estudio»; «Vas con retraso: necesitas 10 días y quedan 5»; «Vas con retraso: necesitas 10 días y quedan 0» | unit |
| CA-14 | — | se llama a `startAdvice` con `[]` y con `[5, 5]` | devuelve «Añade los temas para calcular cuándo empezar» y «Lo tienes dominado: solo repasa» | unit |
| CA-15 | — | se llama a `studyDaysNeeded`, `masteryPct`, `topicStatus` y `priorityScore` | `studyDaysNeeded([4]) = 3`, `studyDaysNeeded([5]) = 0`, `masteryPct([]) = 0`, `masteryPct([5, 0]) = 50`; `topicStatus` devuelve «Dominado» con 4, «Repasar» con 2 y 3, «Sin empezar» con 0 y sin archivos, y «Prioridad» con 0 y archivos o con 1; `priorityScore(0, 0) = 5` y `priorityScore(3, 4) = 0.5` | unit |
| CA-16 | hoy `2026-11-29`; las tareas `t1` y `t2` de la asignatura `s1` (examen el `2026-12-02`) y `t3` sin asignatura; carga `{2026-11-29: 2, 2026-12-01: 1}` | se llama a `rescheduleOverdue` | devuelve `[{t1, 2026-11-30}, {t2, 2026-11-30}, {t3, 2026-12-02}]` y la carga queda en `2026-11-30: 2` y `2026-12-02: 1` | unit |
| CA-17 | una tarea cuya asignatura tuvo examen el `2026-11-20` (ya pasado) y la carga a 0 | se llama a `rescheduleOverdue` con hoy `2026-11-29` | la mueve a `2026-11-29`. Con dos días empatados en carga mínima, elige siempre el más temprano. Sin asignatura, nunca la pone después de `2026-12-05` (hoy + 6) | unit |
| CA-18 | — | se llama a `passed` y a `suggestedMastery` | `passed(4, 5)` es true, y `passed(3, 5)` y `passed(0, 0)` son false; `suggestedMastery([])` es null, `["dominado","pendiente","practicando"]` da 2, `["dominado","pendiente"]` da 3 y todos dominados da 5 | unit |
| CA-19 | los tipos `a` (dominado), `b` (practicando), `c` (dominado) y `d` (pendiente), en ese orden | se llama a `nextExerciseType` con el actual `b`, después `d`, y con una lista en la que todos salvo el actual están dominados | devuelve `d`, después `b`, y después `null` | unit |
| CA-20 | — | se consulta `NEXT_FILE_STATUS` | pendiente → en_curso → hecho → pendiente | unit |
| **Unit: Proyectos, Gym y Contenido** | | | | |
| CA-21 | las notas pain, market y monetization a 10 y el resto a 1 | se llama a `ideaScore`, `formatScore` y `strongestCriteria` | `ideaScore` es 5.8 (98/17 redondeado a una cifra); todo a 10 da 10 y todo a 1 da 1; `formatScore(5.8)` es «5,8» y `formatScore(7)` es «7,0»; `strongestCriteria` devuelve `["dolor del problema", "tamaño de mercado"]` | unit |
| CA-22 | — | se llama a `projectIncome` y se recorren `NEXT_COLUMN` y `NEXT_INVOICE_STATUS` | `projectIncome(0, 1000) = 1000`, `projectIncome(500, 1000) = 500`, `projectIncome(0, null) = 0`; idea → todo → doing → done → null; emitida → cobrada → vencida → emitida | unit |
| CA-23 | — | se llama a `estimatedMax`, `repsTarget` y `formatSet` | `estimatedMax(100, 1) = 100`, `estimatedMax(100, 0) = 100` y `estimatedMax(100, 10) ≈ 133.33`; `repsTarget("6-8") = 6`, `repsTarget("8") = 8` y `repsTarget("fallo")` es null; `formatSet({weight_kg: 82.5, reps: 6})` es «82,5 × 6» y `formatSet({weight_kg: null, reps: 12})` es «PC × 12» | unit |
| CA-24 | las series (hecha, 100 kg, 5), (sin hacer, 200 kg, 5), (hecha, 110 kg, 1), (hecha, peso null, 10) y (hecha, `"90.5"`, 0) | se llama a `bestSet` | devuelve la de 100 × 5 con `max ≈ 116.67`; con una lista sin series válidas devuelve null | unit |
| CA-25 | un vídeo en cada fase, con `record_date`, `edit_date` y `publish_date` distintas | se llama a `nextStage`, `nextTask` y `tasksOn` | `nextStage` sigue guion → grabar → editar → programado → publicado → null; `nextTask` devuelve `record_date` en guion y grabar, `edit_date` en editar y `publish_date` en programado y publicado, con la fecha del vídeo; `tasksOn(videos, día)` devuelve solo los pares (vídeo, tarea) cuya fecha es ese día | unit |
| **Unit: lib** | | | | |
| CA-26 | instantes junto a los cambios de hora de 2026 en Madrid (29 mar y 25 oct) | se llama a `todayISO` y a `nowTime` | `todayISO(2026-03-28T23:30Z) = "2026-03-29"`, `todayISO(2026-10-24T22:30Z) = "2026-10-25"`, `todayISO(2026-10-25T22:30Z) = "2026-10-25"` y `todayISO(2026-12-31T23:30Z) = "2027-01-01"`; `nowTime(2026-03-29T01:30Z) = "03:30"` y `nowTime(2026-10-25T01:30Z) = "02:30"`; pasa igual con `TZ=UTC` y con `TZ=Europe/Madrid` en el proceso (DP-6) | unit |
| CA-27 | — | se llama a los helpers de calendario | `addDays("2026-03-28", 1) = "2026-03-29"`, `addDays("2026-12-31", 1) = "2027-01-01"` y `addDays("2028-02-28", 1) = "2028-02-29"`; `daysBetween("2026-03-28", "2026-03-30") = 2` y `daysBetween("2026-10-24", "2026-10-26") = 2`; `addMonths("2026-12-01", 1) = "2027-01-01"`; `daysInMonth("2028-02-01") = 29` y `daysInMonth("2026-02-01") = 28`; `weekdayMonday("2026-11-29") = 6` y `weekdayMonday("2026-11-30") = 0`; `weekStart("2026-11-29") = "2026-11-23"`; `periodStart("2026-11-29", …)` da `"2026-11-01"`, `"2026-10-01"` y `"2026-01-01"` (mes, trimestre y año); `hoursBetween("09:30", "11:00") = 1.5`, y con `null` o con el fin antes del inicio da 0; `countdown` da «Pasado» con -1, «Hoy» con 0, «Mañana» con 1 y «15 d» con 15 | unit |
| CA-28 | `"2026-11-26"` (jueves) | se llama a `formatDay`, `formatShortDay`, `formatLongDay` y `formatMonth` | `formatDay` empieza por «jue», contiene «26» y «nov», y no tiene ni punto ni coma; `formatShortDay` contiene «26» y «nov» sin punto; `formatLongDay` contiene «jueves» y «noviembre»; `formatMonth` es «noviembre de 2026» | unit |
| CA-29 | — | se llama a `formatMoney`, `formatPerHour`, `formatHours` y `ratio` | `formatMoney(12500)` es «12.500 €» (con espacio duro U+00A0 antes de €) y sin decimales; `formatPerHour(24.5)` es «24,5 €/h» y `formatPerHour(null)` es «—»; `formatHours(2.5)` es «2,5 h»; `ratio(10, 4) = 2.5`, y `ratio(10, 0)` y `ratio(10, -1)` son null | unit |
| CA-30 | — | se llama a `groupBy` y a `sum` | `groupBy` mantiene el orden de llegada dentro de cada grupo; `sum` suma bien `[1, "2.5", null]` y da 3.5 | unit |
| CA-31 | un `FormData` con espacios, comas decimales, valores fuera de catálogo y un `File` | se leen los campos con `text`, `optText`, `optInt`, `optNumber`, `oneOf`, `list` y `coverFields` | `text` recorta los espacios y devuelve `""` si falta el campo o es un `File`; `optText("")` es null; `optInt("3,6") = 4` y `optInt("abc")` es null; `optNumber("2,5") = 2.5`; `oneOf` devuelve el valor por defecto si el valor no está permitido; `list("Next.js, , Stripe ,")` es `["Next.js", "Stripe"]`; `coverFields` recorta `glyph` a 4 caracteres y usa `study` y `dots` por defecto | unit |
| CA-32 | `userId = "u1"` | se llama a `uploadedFile` con `file_path` `"u1/subjects/s/a.pdf"`, `"u2/a.pdf"`, `"u1abc/a.pdf"`, `""` y `"u1/../u2/a.pdf"` | con la primera devuelve `{ path, name: "a.pdf", size: 0, mime: null }` (el nombre sale de la ruta si falta `file_name`); con la segunda, la tercera y la cuarta devuelve null; con la quinta, lo que diga DP-13 (si se acepta A, null) | unit |
| CA-33 | los esquemas `StudyTaskInput`, `ExerciseTypeInput` y `PracticeItemInput` | se validan entradas mínimas correctas y entradas con día `"29/11/2026"`, título vacío, título de 201 caracteres, tipo fuera de `STUDY_TASK_KINDS`, `cantidad` negativa y `opciones` con 1 o con 7 elementos | las correctas pasan, `tipo` sale `"estudiar"` si falta, y todas las demás fallan | unit |
| CA-34 | la base de datos local con las migraciones aplicadas | se compara cada catálogo de `constants.ts` con su enum de Postgres (`pg_enum`): SUBJECT_TONES↔tone, COVER_PATTERNS↔cover_pattern, FILE_KINDS↔file_kind, FILE_STATUS↔file_status, EXAM_KINDS↔exam_kind, EDUCATION_KINDS↔education_kind, EDUCATION_LEVELS↔education_level, AGENDA_CATEGORIES↔agenda_category, INBOX_KINDS↔inbox_kind, PROJECT_STATUS↔project_status, FEATURE_COLUMNS↔feature_column, LEVELS↔level, INVOICE_STATUS↔invoice_status, EXPENSE_CATEGORIES↔expense_category, VIDEO_STAGES↔video_stage, VIDEO_FORMATS↔video_format, PHOTO_ANGLES↔photo_angle, GOAL_METRICS↔goal_metric, EXERCISE_STATUS↔exercise_status, PRACTICE_MODES↔practice_mode y STUDY_TASK_KINDS↔study_task_kind; y las claves de `IDEA_CRITERIA` con las columnas `score10` de `ideas` | cada par tiene exactamente los mismos valores; `VIDEO_STAGES` y `video_stage` también van en el mismo orden; un enum de Postgres que no esté en la lista hace fallar el test, con su nombre | integ (DP-8) |
| **Integración: RLS y Storage** | | | | |
| CA-35 | la base de datos local | se consultan las tablas del esquema `public` en el catálogo de Postgres | todas tienen RLS activado, una columna `user_id uuid not null` con FK a `auth.users` y `on delete cascade`, y una única política, «solo el propietario», `for all to authenticated` con `using` y `with check` `user_id = (select auth.uid())`; ninguna tiene otra política | integ |
| CA-36 | la lista de tablas de CA-35 y el mapa de filas mínimas de los tests (una función por tabla que crea una fila válida, con sus padres) | se comparan | cada tabla tiene su fila mínima; si falta alguna (p. ej. una tabla nueva), el test falla con su nombre | integ |
| CA-37 | una fila de A en la tabla T (para cada T de CA-35) | B intenta leerla por `id`, actualizarla y borrarla con su sesión | la lectura devuelve 0 filas; la actualización y el borrado no dan error pero afectan a 0 filas, y la fila de A, leída como A, sigue igual | integ |
| CA-38 | la sesión de B (para cada T) | B inserta una fila con `user_id` = el id de A, y otra sin `user_id` | la primera falla con el código `42501` (violación de RLS) y no se crea nada; la segunda se guarda con `user_id` = el id de B | integ |
| CA-39 | una fila de A (para cada T) y un cliente anónimo (clave publicable, sin sesión) | el anónimo lee la tabla y prueba a insertar | la lectura devuelve 0 filas y la inserción falla | integ |
| CA-40 | un objeto `A/prueba.txt` subido por A al bucket `files` | B intenta descargarlo, firmar su URL, listar la carpeta `A/` y subir `A/otro.txt`, y un anónimo intenta descargarlo | la descarga, la firma y la subida fallan, el listado sale vacío y el anónimo no lo descarga; A sí puede descargarlo y firmarlo | integ |
| **Integración: Server Actions** | | | | |
| CA-41 | el usuario A en `runAsUser` | se llaman `createInboxItem` (content «Comprar café»), `saveSubject(null)` (name «Álgebra»), `saveClient(null)` (name «ACME»), `saveContentIdea(null)` (title «Idea»), `saveRoutine(null)` (name «Pierna») y `logHours` (un proyecto de A, hours «2,5») | cada una devuelve `undefined` (sin error) y hay una fila nueva de A con esos valores (`time_entries.hours = 2.5`) | integ |
| CA-42 | el usuario A en `runAsUser` | se llaman con datos inválidos `createInboxItem` (content vacío), `saveSubject` (name vacío), `saveClient` (name vacío), `saveContentIdea` (title vacío), `saveRoutine` (name vacío) y `logHours` (hours «25») | devuelven, en orden, `{ error }` con «Escribe algo», «Ponle un nombre a la asignatura», «Ponle un nombre al cliente», «Escribe la idea», «Ponle un nombre a la rutina» y «Elige proyecto y unas horas entre 0 y 24», y no se crea ninguna fila | integ |
| CA-43 | un cliente de A | A lo edita con `saveClient(id)`, y después B llama a `saveClient(id)` con otro nombre | tras la edición de A, el cliente tiene el nombre nuevo y no hay fila nueva (`upsert` actualiza); tras la de B, no hay error y el cliente sigue con el nombre que puso A | integ |
| CA-44 | una fila de `inbox_items` y otra de `agenda_items` de A | se llama a `deleteRow("inbox_items", id)` como A, a `deleteRow("inbox_items", idDeA)` como B, a `deleteRow("subjects" as never, id)` y a `setFlag("agenda_items", id, true)` como A | la primera borra la fila; la de B no da error y la fila de A sigue; la tercera devuelve `{ error: "Tabla no permitida" }`; la cuarta deja `done = true` | integ |
| CA-45 | el usuario A | llama a `saveSubject(null)` con `file_path` = `"<idDeB>/covers/x.png"` | la asignatura se crea con `cover_path` null | integ |
| CA-46 | el usuario A | llama a `createHabit` con un nombre de 81 caracteres (lo rechaza un `check` de Postgres) y a `deleteSubject(id)` sobre una asignatura suya | la primera devuelve `{ error }` con el mensaje de Postgres y no lanza; la segunda borra la asignatura y lanza la redirección de Next a `/estudios` (el test la comprueba con un helper) | integ |
| **Integración: MCP** | | | | |
| CA-47 | la ruta `api/mcp/[secret]` llamada dentro del proceso (DP-12) | se le manda un `initialize` con un secreto inventado, con 48 caracteres hexadecimales que no tiene nadie y con un secreto vacío | responde 404 las tres veces y no crea ninguna sesión | integ |
| CA-48 | `MCP_SECRET` (dueño) | se manda `initialize` y después `tools/list` con `Accept: application/json, text/event-stream` | responde 200 y la lista tiene los mismos nombres que `MCP_TOOLS`, ni uno más ni uno menos | integ |
| CA-49 | una asignatura «Solo de A» del dueño y otra «Solo de B» de la pareja | se llama a `tools/call estudios` con el secreto de la pareja (`settings.mcp_secret`) y después con `MCP_SECRET` | con el de la pareja, la respuesta contiene «Solo de B» y no «Solo de A»; con el del dueño, al revés | integ |
| CA-50 | el dueño, con `settings.notifications.silencio = false`, una suscripción push y web-push simulado (claves VAPID falsas y `sendNotification` espiado, DP-4) | se llama a `tools/call enviar_aviso` con `titulo: "Prueba"` y sin `cuando` | responde «Aviso enviado.»; hay una fila de `notifications` del dueño con `kind = 'claude'`, `title = 'Prueba'` y `sent_at` no nulo; `sendNotification` se llama una vez con el endpoint de su suscripción; la pareja no tiene filas nuevas | integ |
| CA-51 | el caso de CA-50 | se llama a `enviar_aviso` con `titulo: ""`, y después con `cuando` dentro de 1 día | la primera devuelve `isError: true` y no crea filas; la segunda crea una fila con `send_at` igual a esa fecha y `sent_at` nulo, y `sendNotification` no se llama | integ |
| **Integración: cron** | | | | |
| CA-52 | la ruta `api/cron/notificaciones` | se llama a `GET ?momento=manana` sin `Authorization`, con `Bearer otro` y con `Basic <CRON_SECRET>` | responde 401 las tres veces y ninguna factura ni aviso cambia | integ |
| CA-53 | A con una factura `emitida` que venció ayer, una suscripción push y `facturas` activado; B con una factura `emitida` que vence dentro de 10 días; web-push simulado | se llama a `GET ?momento=manana` con `Authorization: Bearer <CRON_SECRET>` | responde 200 con `momento: "manana"` y una entrada sin `error` por cada usuario; la factura de A pasa a `vencida` y la de B sigue `emitida`; A tiene un aviso `facturas` con el título «Una factura ha vencido»; `sendNotification` se llama con el endpoint de A y nunca con un aviso de A hacia otro endpoint | integ |
| CA-54 | A, con racha 0 y una tarea del plan de hoy sin hacer | se llama a `GET ?momento=tarde` con el Bearer correcto | responde 200 con `momento: "tarde"` y A tiene un aviso `plan` con el título «Te queda 1 tarea del plan de hoy» | integ |
| **e2e** | | | | |
| CA-55 | un navegador sin sesión (proyectos móvil y escritorio) | abre `/`, `/estudios` y `/gym` | acaba en `/login` y ve los campos «Email» y «Contraseña» | e2e |
| CA-56 | la pantalla `/login` | el dueño entra con su email y su contraseña | llega a `/` y ve la navegación «Navegación principal» (móvil) o el menú lateral (escritorio) | e2e |
| CA-57 | la pantalla `/login` | se entra con una contraseña incorrecta | sigue en `/login` y ve un `role=alert` con «Email o contraseña incorrectos» | e2e |
| CA-58 | una sesión iniciada (`storageState` del dueño) | abre `/login` | acaba en `/` | e2e |
| CA-59 | la sesión del dueño (móvil y escritorio) | abre `/`, `/estudios`, `/proyectos`, `/contenido`, `/gym` y `/calendario` | cada respuesta tiene estado < 400, no sale «Algo ha fallado», no hay ningún `pageerror` y, en las cinco primeras, el enlace del módulo en la navegación visible tiene `aria-current="page"` | e2e |
| CA-60 | el helper de e2e que siembra datos con el cliente de un usuario | siembra para el dueño una asignatura con un nombre único y después se abre `/estudios` como el dueño y como la pareja | el dueño la ve y la pareja no | e2e |
| CA-61 | el servidor de `next start` del e2e | se piden `POST /api/mcp/secreto-malo` y `GET /api/cron/notificaciones` sin cabeceras | responden 404 y 401 (no redirigen a `/login`) | e2e |
| CA-62 | `/login` y las pantallas de CA-59, si se acepta DP-3 | se analizan con `@axe-core/playwright` | no hay ninguna violación de impacto `critical`; las `serious` salen en el informe o, según DP-3, también hacen fallar el test | a11y |
| **CI y estático** | | | | |
| CA-63 | `.github/workflows/ci.yml` | se inspecciona el archivo | se dispara con `push` y `pull_request`; tiene pasos de `npm ci`, lint, `tsc --noEmit`, `test:unit`, arranque de Supabase, `test:env`, `test:integ` y `build` (y `test:e2e` si DP-2 lo pide); fija la versión de Node de DP-9; y no contiene `secrets.` | estático |
| CA-64 | una rama con un test unitario que falla a propósito | se hace push | el workflow sale en rojo en GitHub; al quitar el fallo, sale en verde | estático (comprobación manual una vez) |
| CA-65 | el repo con esta spec hecha | se ejecutan `npm run lint`, `npx tsc --noEmit` y `npm run build` | los tres terminan sin errores y también analizan los archivos de test y de configuración nuevos | estático |
| CA-66 | `.gitignore` | se ejecuta `git check-ignore` sobre `.env.test`, `playwright/.auth/dueno.json`, `test-results/x`, `playwright-report/index.html`, `blob-report/x`, la carpeta del build de e2e (DP-16) y `coverage/x` | todos están ignorados; `supabase/config.toml` no | estático |
| CA-67 | el cambio terminado | se revisa `CLAUDE.md` | la sección Comandos lista `db:start`, `db:stop`, `db:reset`, `test:env`, `test`, `test:unit`, `test:integ`, `test:e2e` y `test:all`, y hay una sección «Tests» con dónde van los tests, cómo añadir la fila mínima de una tabla nueva (CA-36), cómo sembrar datos en e2e y la guardia de producción | estático (tarea del documentador) |

## 4. Fuera de alcance

- Los e2e de los flujos de cada módulo (crear, editar, borrar, sesiones en directo…): son la spec 003.
- Los tests de la spec 001 y cualquier cambio de la feature de valorar ideas.
- Exigir una cobertura mínima que haga fallar el CI, salvo que DP-7 decida otra cosa.
- Tests visuales con captura de pantalla, tests de componentes de React (Testing Library), tests de rendimiento o de carga, y mutation testing.
- Tests contra producción o contra un proyecto de Supabase en la nube, y comprobar la deriva del esquema entre producción y las migraciones (`supabase db diff --linked`).
- pgTAP o tests escritos en SQL.
- Llamadas reales a Gemini y pushes reales a dispositivos, y tests del service worker y del modo sin conexión.
- Cambiar los usos de la hora actual fuera de `lib/dates.ts` (`estudios/actions.ts:342`, `review.tsx:45`, `notify.ts:30,51`, `avisos/queries.ts`, `estudios/queries.ts`) para inyectar un reloj.
- Arreglar lo que destapen los tests más allá de lo que diga DP-14 (p. ej. que `setFlag` no tenga lista de tablas, o el texto de `formatMoney`).
- Añadir `data-testid`: los selectores son accesibles (rol, etiqueta, nombre).
- Hooks de pre-commit (husky, lint-staged).
- Datos de demo o un seed realista para desarrollar.
- Cambiar el modelo de RLS o de Storage.

## 5. Cómo se implementaría

- **Enfoque:** vitest con dos proyectos (`unit` e `integ`) en un solo `vitest.config.ts`; Supabase local con la CLI fijada como dependencia de desarrollo; Playwright con un proyecto `setup` (login y `storageState`), uno `movil` (iPhone, DP-11) y uno `escritorio` (Chromium). La integración reutiliza el seam que ya existe (`runAsUser` y `runAsOwner` de `lib/supabase/owner.ts`): dentro de ese contexto, `requireUser()` no lee cookies ni llama a `io()`, y `mutate()` no llama a `updateTag` ni a `refresh()`. Así las Server Actions, las consultas, el MCP y el cron corren tal cual, sin mockear `next/headers` ni `next/cache`. Solo hace falta el stub de `server-only` (DP-1). Push y Gemini van sin clave; en integración, `web-push` se simula con `vi.mock` (DP-4).
- **Backend (infraestructura de test; zonas de archivos para el plan):**
  - `vitest.config.ts`:
    - proyecto `unit`: `src/**/*.test.ts`, entorno node, `TZ` según DP-6 y sin `globalSetup` de red;
    - proyecto `integ`: `tests/integ/**/*.test.ts`, `globalSetup` con la guardia, la comprobación de que Supabase responde y la carga de `.env.test`, en serie (`fileParallelism: false`, DP-5) y con un `testTimeout` amplio;
    - los dos con el alias `@/` → `src/` y `server-only` → `tests/support/server-only.ts` (vacío).
  - `tests/support/`:
    - `env.ts`: cargador de `.env.test` (con `process.loadEnvFile` de Node o un parser mínimo; nunca lee `.env`), `assertLocalTestEnv()` y `testServerEnv()`;
    - `users.ts`: crear y borrar usuarios con la clave secreta, y limpiar su carpeta de Storage;
    - `clients.ts`: `clientAs(usuario)`, que inicia sesión con contraseña, y un cliente anónimo;
    - `db.ts`: un cliente de Postgres directo (puerto 54322) solo para leer el catálogo (CA-34 y CA-35);
    - `tables.ts`: la fila mínima de cada tabla (CA-36);
    - `mcp.ts`: un cliente JSON-RPC mínimo que manda `initialize`, `tools/list` y `tools/call` con las cabeceras de Streamable HTTP, y entiende la respuesta en JSON o en SSE (`data: …`);
    - `push.ts`: el mock de `web-push`;
    - `next.ts`: `expectRedirect(promesa, ruta)`.
  - `tests/integ/`: `rls.test.ts`, `storage.test.ts`, `catalogos.test.ts`, `actions/<modulo>.test.ts`, `mcp.test.ts` y `cron.test.ts`. MCP y cron llaman directamente a las funciones `POST` y `GET` que exportan sus `route.ts`, con un `Request` construido a mano (DP-12).
  - `src/**/<archivo>.test.ts`: los unitarios, junto a su código (DP-18).
  - `scripts/test-env.mjs`: lee `npx supabase status -o json`, escribe `.env.test` y crea (si no existen) el dueño y la pareja, con el `mcp_secret` de la pareja.
  - `supabase/config.toml` (de `supabase init`, versionado):
    - `project_id` propio;
    - `auth.enable_signup = false` (como en producción) y sin confirmación de email;
    - `db.major_version` igual que en producción (hay que mirarlo en el panel de Supabase);
    - `site_url` y redirecciones a `http://127.0.0.1:3100`;
    - sin `seed.sql`.
  - `package.json`:
    - scripts `db:start`, `db:stop`, `db:reset`, `test:env`, `test`, `test:unit`, `test:integ`, `test:e2e` y `test:all` (DP-15);
    - dependencias de desarrollo de DP-17.
  - `.github/workflows/ci.yml` (sección 2 y CA-63). Se propone:
    - un job `checks` (lint, tsc y unit);
    - un job `integracion` (`supabase/setup-cli` o la CLI de `node_modules`, `supabase start` sin Studio, correo, realtime, edge functions ni analytics, `test:env`, `test:integ`, `build` y, según DP-2, `test:e2e` en el mismo job para aprovechar el Supabase ya levantado);
    - `concurrency` para cancelar las ejecuciones viejas de la misma rama.
  - `.gitignore`: `/test-results`, `/playwright-report`, `/blob-report`, `/playwright/.auth`, `/playwright/.cache` y la carpeta del build de e2e. `.env.test` ya queda ignorado por `.env*`.
  - `eslint.config.mjs`: ignorar los informes generados. Los tests importan `describe`, `it` y `expect` de `vitest` de forma explícita: sin globales, así no hay que tocar `tsconfig`.
- **Frontend (e2e):**
  - `playwright.config.ts`:
    - `webServer` con `next build` y `next start -p 3100`, el entorno de `testServerEnv()`, `reuseExistingServer: false` y el build en la carpeta de DP-16 (con `E2E_SKIP_BUILD=1` se salta el build si esa carpeta ya existe);
    - `use`: `locale: "es-ES"`, `timezoneId: "Europe/Madrid"`, `serviceWorkers: "block"` y `baseURL` en el puerto 3100;
    - proyectos `setup`, `movil` y `escritorio`, y `globalSetup` con la guardia.
  - `tests/e2e/`:
    - `auth.setup.ts` (hace login como el dueño y como la pareja y guarda `playwright/.auth/{dueno,pareja}.json`);
    - `login.spec.ts`, `smoke.spec.ts`, `api.spec.ts` y, según DP-3, `a11y.spec.ts`;
    - `support/seed.ts` (sembrar datos con el cliente de un usuario: CA-60; lo reutilizan la 003 y la 001).
  - Las pantallas de la app no cambian.
- **Shared (cambios mínimos en código de producción, justificados):**
  - `next.config.ts`: `distDir` sale de una variable de entorno (p. ej. `NEXT_DIST_DIR`) y por defecto sigue siendo `.next` (solo si se acepta DP-16). Así el build de e2e, hecho con las URL locales incrustadas en `NEXT_PUBLIC_*`, nunca se confunde con uno de producción.
  - `src/lib/form.ts`: rechazar los segmentos `..` y las barras invertidas en `uploadedFile` (solo si se acepta DP-13A). Es una línea.
  - **No** hace falta exportar un helper nuevo en `owner.ts`: `runAsUser` y `runAsOwner` ya están exportados. Como `remember()` guarda las sesiones por email en un `Map` del módulo, los usuarios desechables llevan siempre un email único (y vitest aísla los módulos por archivo).
  - **No** hace falta un `APP_TEST_MODE` si se acepta DP-4A: `pushConfigured()` y `aiConfigured()` ya devuelven false sin claves, y `deliverDue` marca los avisos como enviados sin mandar nada.
  - No hay esquemas zod nuevos. Si DP-1 = B, se moverían `StudyTaskInput`, `ExerciseTypeInput` y `PracticeItemInput` a archivos sin `server-only`.
  - `CLAUDE.md`: Comandos y una sección «Tests» (CA-67). Es una tarea del documentador, al final.
- **Alternativas descartadas:**
  - *Jest:* configurar ESM, TS y los alias cuesta más, y vitest va más rápido en un proyecto de Vite y ESM.
  - *Mockear Supabase:* no prueba RLS, que es lo más importante para dos usuarios con los datos separados.
  - *Un proyecto de Supabase en la nube para test:* cuesta dinero, depende de la red, acumula datos entre ejecuciones y acerca los tests a las claves reales.
  - *pgTAP:* prueba RLS muy bien, pero añade otra herramienta y otro lenguaje; con supabase-js se prueba lo mismo que hace la app.
  - *Escribir a mano un test por tabla:* se olvidan las tablas nuevas. Se genera desde el catálogo, y CA-36 obliga a dar la fila mínima.
  - *Correr los e2e contra `next dev`:* la caché de pantallas de dev da falsos resultados tras las acciones (CLAUDE.md, «Carga instantánea»).
  - *Cypress:* no tiene WebKit, y el usuario usa Safari en el iPhone.

## 6. Cambios en datos y API

- **Base de datos:** sin cambios de esquema ni migraciones nuevas. Se añade `supabase/config.toml`, que solo afecta al Supabase local. Si DP-14 lleva a corregir una migración que no aplica en limpio, eso se decide aparte.
- **API:** sin cambios. No se añade ningún endpoint de test ni ninguna ruta nueva en producción.

## 7. Choques con la app actual

- **D-007 y D-008:** se cumplen (las tres capas, unit de toda la lógica, RLS, MCP, cron y e2e de login; local y GitHub Actions; Supabase local). El smoke de las pantallas principales va un poco más allá del «e2e de login» de D-008, pero lo pide el brief; si se quiere ajustar al pie de la letra, se pasa a la 003.
- **CLAUDE.md, «No edites una migración ya aplicada: crea una nueva»:** si alguna de las 8 migraciones no aplica en limpio (nunca se ha probado), arreglarla con una migración nueva no sirve, porque la que falla va antes. Podría hacer falta una excepción a la regla (DP-14).
- **CLAUDE.md, «Comandos»:** cambia y lo actualiza el documentador (CA-67).
- **`.gitignore` con `.env*`:** ya ignora `.env.test`. Si DP-10 = B (versionarlo), hay que añadir `!.env.test`.
- **El `.env` real con claves de producción:** Next lo carga siempre con `next build` y `next start`. Por eso hay que pasar todas las claves de forma explícita (CA-5) y separar la carpeta del build (DP-16).
- **CLAUDE.md, «`mutate()` no llama a `refresh()` en ese contexto»:** los tests de integración corren como el MCP, así que **no** cubren el camino del navegador (`updateTag` + `refresh`). Lo cubren los e2e: un poco el smoke de esta spec y, sobre todo, la 003.
- **Spec 001:**
  - Dice que `features/estudios/practice.ts` no lleva `server-only`, pero sí lo lleva. No afecta a su diseño (`review.ts` sin `server-only` está bien), pero hay que corregir la frase.
  - Su CA-14 pide «unit (orden de `getIdeas`)», pero `getIdeas` es una consulta (`server-only` + Supabase): con esta base es un test de integración.
  - Su CA-3 (el portapapeles) solo se puede automatizar en Chromium: Playwright no da permisos de portapapeles en WebKit. Por eso esta base tiene un proyecto de escritorio en Chromium.
  - Su CA-25 (a11y) necesita `@axe-core/playwright`, que depende de DP-3. Si DP-3 = B, la 001 lo tendría que instalar.
- **Hallazgos que ya se ven al leer el código** (no se arreglan aquí salvo DP-14):
  - `setFlag(table, …)` no comprueba la tabla, al contrario que `deleteRow`. RLS lo limita a las filas propias, pero una llamada desde el navegador puede cambiar `done` en cualquier tabla propia que tenga esa columna.
  - El comentario de `formatMoney` dice «1.250 €», pero la agrupación de es-ES en ICU probablemente da «1250 €» con cuatro cifras. Por eso CA-29 usa 12 500.
  - `uploadedFile` acepta `u1/../u2/…` (DP-13).
  - Las FK no pasan por RLS: B podría crear un `topic` que apunte al `subject_id` de A si conoce el uuid, y se borraría en cascada con el de A. No filtra datos de A, pero es una referencia cruzada.
- **Regresiones posibles:** solo por los cambios mínimos de producción (`next.config.ts` y `form.ts`, si se aceptan). Los cubren CA-65 y CA-32.

## 8. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Un test escribe en el Supabase de **producción** por cargar `.env` | Baja (con la guardia) | Crítico | Los tests solo leen `.env.test`; guardia de host y de claves en el `globalSetup` de integ y e2e (CA-2 a CA-6); el servidor de e2e recibe todas las claves de forma explícita (CA-5); CI sin secretos (CA-63) |
| Alguna de las 8 migraciones no aplica en limpio (nunca se ha probado; producción pudo recibir cambios a mano) | Media | Alto | Es justo lo que destapa CA-7. Qué hacer: DP-14. Si el esquema de producción tiene cambios que no están en las migraciones, los tests pasarían en local y no reflejarían producción: queda fuera de alcance, pero se avisa |
| En Windows, Hyper-V se reserva rangos de puertos que incluyen 54321–54324, y `supabase start` falla con «access a socket in a way forbidden» | Media | Medio | Mirarlo con `netsh int ipv4 show excludedportrange protocol=tcp`; si choca, cambiar los puertos en `config.toml` (y `test:env` los lee de `supabase status`) |
| Docker Desktop no está arrancado o tiene poca memoria; la primera vez `supabase start` tarda varios minutos | Alta | Bajo | Mensaje claro (CA-8), servicios que no se usan excluidos y la nota en CLAUDE.md |
| `mcp-handler` o algo de las rutas necesita el runtime de Next al llamarlo dentro del proceso | Media | Medio | DP-12: si falla, se pasa a HTTP contra `next start` (como CA-61) y se pierde el mock de web-push en esos tests (se compara entonces `sent_at` sin push) |
| `cache()` de React fuera de RSC, `unstable_rethrow` o `after()` se comportan distinto en vitest | Baja | Medio | `cache` sin RSC no memoriza (como en las rutas API, que es lo que hace el cron). No se prueba `addStudyFile`, que usa `after()`. Si hiciera falta, el proyecto `integ` resuelve con la condición `react-server` |
| `lib/env.ts` y `lib/push.ts` leen las variables al importarse (`SUPABASE_URL`, `PUSH_PUBLIC_KEY`): si el test las fija tarde, el módulo se queda con las vacías | Alta si no se evita | Medio | `.env.test` se carga en el `setupFiles` del proyecto `integ`, antes de importar nada; los tests de push fijan las claves falsas con `vi.stubEnv` y después importan la ruta de forma dinámica, tras `vi.resetModules()` |
| «No molestar de noche» (activado por defecto) hace que los tests de push fallen si se ejecutan entre las 23:00 y las 8:00 de Madrid | Alta si no se evita | Medio | Las filas mínimas de `settings` de los tests ponen `silencio: false` (CA-50) |
| Las salidas de `Intl` cambian con la versión de ICU de Node (espacios duros, puntos en las abreviaturas) | Media | Bajo | CA-28 comprueba partes y no la cadena exacta; Node fijado en CI (DP-9) |
| WebKit en Windows es más lento o inestable que Chromium | Media | Bajo | Reintentos solo en CI (`retries: 2`); DP-11 da la opción de usar Chromium con el viewport del iPhone |
| Los e2e comparten el dueño y la pareja entre trabajadores, y los datos se acumulan en local | Media | Bajo | El smoke solo lee; lo que se siembra lleva nombres únicos; en CI la base de datos está siempre limpia |
| Los tokens de `storageState` caducan (1 h) | Baja | Bajo | El proyecto `setup` hace login en cada ejecución |
| El cron recorre **todos** los usuarios, también los de otros archivos de test | Media | Medio | Integración en serie (DP-5) y comprobaciones sobre los datos de cada usuario, no sobre totales |
| GitHub Actions tarda (Supabase en el runner, más el build y Playwright): unos 8–12 min por push con e2e | Media | Bajo | `concurrency` para cancelar ejecuciones viejas; e2e según DP-2; minutos gratis del plan |
| **La partición sale grande:** salen unas 10 tareas, más de las ~8 que caben bien en un plan | Alta | Medio | Agrupación en 8 tareas: **T1** infraestructura de vitest, guardia, cargador de entorno, scripts y `.gitignore` (`vitest.config.ts`, `tests/support/env.ts`, `package.json`, `.gitignore`); **T2** unit de `features/*/logic.ts`; **T3** unit de `lib/*` y los esquemas y la comprobación de `MCP_TOOLS`; **T4** Supabase local (`config.toml`, `scripts/test-env.mjs`), CA-7 y CA-9, y RLS, Storage y catálogos (`tests/integ/{rls,storage,catalogos}`); **T5** Server Actions (`tests/integ/actions/`); **T6** MCP y cron (`tests/integ/{mcp,cron}`, `tests/support/{mcp,push}.ts`); **T7** Playwright, smoke, login, API, siembra y a11y (`playwright.config.ts`, `tests/e2e/`, `next.config.ts`); **T8** CI y documentación (`.github/workflows/ci.yml`, `CLAUDE.md`). Dependencias: T1 → (T2 ‖ T3) y T1 → T4 → (T5 ‖ T6 ‖ T7) → T8 |
| Los tests destapan fallos reales (RLS, migraciones, `uploadedFile`) y la spec crece | Media | Medio | DP-14 define qué se arregla aquí y qué se apunta en el backlog |

## 9. Requiere diseño

**no**: no hay pantallas nuevas ni cambia ningún layout. Solo se añade infraestructura de test y, como mucho, dos cambios mínimos de producción sin interfaz (`next.config.ts` y `form.ts`).

## 10. Puntuación

| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 4/10 | No se ve en la app, pero evita que se rompa algo o que la pareja vea datos del dueño (o al revés) tras cada cambio |
| Impacto en el objetivo del proyecto | 8/10 | Hace que el desarrollo con agentes sea fiable: cada spec trae tests que se ejecutan en local y en CI |
| Urgencia / desbloquea otras | 9/10 | Bloquea a la 003 y a la 001 (D-007, D-008); el usuario quiere todos los tests antes de seguir con features |
| **Importancia** (media) | **7/10** | (4 + 8 + 9) / 3 = 7 |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **3/10** | De 3 a 5 días: tres capas de herramientas, Supabase local en Windows y en CI, unos 67 CA, 37 tablas con su fila mínima, y el riesgo de que las migraciones no apliquen en limpio |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,7** | (7 × 2 + 3) / 3 = 5,67 |

## 11. Decisiones pendientes

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Cómo se prueban los módulos con `import "server-only"` (esquemas de `plan.ts` y `practice.ts`, `MCP_TOOLS`, acciones y consultas)? | **A)** Alias de `server-only` a un archivo vacío en vitest. Pros: no toca producción y sirve también para integración. Contras: la protección de `server-only` no actúa en los tests (en build sí). **B)** Sacar los esquemas a archivos sin `server-only`. Pros: más limpio para unit. Contras: mueve código, no sirve para integración (que lo necesita igual) y no cubre `MCP_TOOLS` | A (alta) | Stub vacío de `server-only` con alias en vitest |
| DP-2 | ¿Los e2e corren en CI? | **A)** No, solo en local. Pros: CI rápido y barato. Contras: se olvidan y se rompen sin que nadie lo vea. **B)** Sí, en cada push y PR, en el job de integración (Supabase ya levantado, unos +5 min). **C)** Solo en PR y `workflow_dispatch`. Contras: el dueño hace push directo a `main`, así que casi nunca correrían | B (media). Si los minutos de Actions se quedan cortos, C | Sí, en cada push y PR, en el job de integración |
| DP-3 | ¿Se comprueba la accesibilidad con axe en esta spec? | **A)** Sí: `@axe-core/playwright` en `/login` y las pantallas del smoke; fallan las `critical`, y las `serious` se informan sin fallar. **B)** No; se instala en la 003 o en la 001. **C)** Sí, y fallan también las `serious` | A (media). Deja lista la herramienta para el CA-25 de la 001 sin bloquear la 002 por fallos de contraste que ya existan. Las `serious` que salgan van al backlog | Sí: fallan las `critical`, las `serious` solo se informan |
| DP-4 | ¿Cómo se cortan push y Gemini en los tests? | **A)** Sin claves en `.env.test` (`pushConfigured()` y `aiConfigured()` ya son false). En integración, claves VAPID falsas y `vi.mock("web-push")` para comprobar a quién se manda. Pros: cero código de producción. Contras: los e2e no pueden comprobar el envío. **B)** Una variable `APP_TEST_MODE` que haga que `sendPush` y Gemini solo apunten lo que harían. Contras: una rama de test en producción, que podría activarse por error | A (alta) | Sin claves, más `vi.mock("web-push")` en integración; sin `APP_TEST_MODE` |
| DP-5 | ¿Cómo se aísla la base de datos entre tests? | **A)** Usuarios desechables por archivo de integración (email único), que se borran al terminar (la cascada limpia sus filas), más el dueño y la pareja fijos para e2e y MCP; integración en serie; `db:reset` solo a mano o en CI (donde la base de datos ya está limpia). **B)** `supabase db reset` antes de cada archivo. Pros: aislamiento total. Contras: de 10 a 30 s por archivo y vuelve a crear los usuarios. **C)** Usuarios fijos y limpieza por tabla. Contras: frágil | A (media) | Usuarios desechables por archivo (la cascada limpia sus filas); dueño y pareja fijos; integración en serie |
| DP-6 | ¿Con qué zona horaria corre el proceso de los tests (y el servidor de e2e)? | **A)** `TZ=UTC`, como Vercel y el runner de CI, y el navegador de Playwright en `Europe/Madrid`, como el iPhone. **B)** `Europe/Madrid` en todo. **C)** A, y además el archivo de fechas se ejecuta una segunda vez con `TZ=Europe/Madrid` (otro proyecto de vitest) | C (media). A refleja producción; la segunda pasada demuestra que `lib/dates.ts` no depende de la zona del proceso | Proceso en UTC como Vercel, navegador en Europe/Madrid, y una segunda pasada de fechas con Madrid |
| DP-7 | ¿Se exige una cobertura mínima? | **A)** No; solo se genera el informe (`--coverage`) cuando se pide. **B)** Umbral solo para los archivos puros (`features/*/logic.ts` y `lib/{dates,format,collections,form}.ts`), p. ej. el 90 % de las líneas. **C)** Umbral global. Contras: empuja a escribir tests de relleno | A (media). B es razonable si se quiere un suelo en la lógica pura. Está fuera de alcance salvo que se elija B o C | Sin umbral; informe opcional |
| DP-8 | ¿Contra qué se comparan los catálogos de `constants.ts`? | **A)** Contra `pg_enum` en la base de datos local (integración). Pros: es la verdad después de todas las migraciones, incluidos los futuros `alter type … add value`. **B)** Contra el texto SQL de las migraciones (unit). Pros: sin Docker. Contras: el parser se rompe con cambios de formato o con `alter type` | A (media) | Contra `pg_enum` en integración |
| DP-9 | ¿Qué versión de Node se fija en CI? | **A)** La que tenga configurada el proyecto en Vercel (hay que mirarla). **B)** Node 24 (LTS activa). **C)** Node 22 (LTS en mantenimiento) | A (alta); si no se puede mirar, B (media). Next 16 pide Node ≥ 20.9. Se añade también `engines` o `.nvmrc` para que local y CI coincidan | Node 24 (no se conoce la de Vercel; queda anotado para revisarlo), con `engines` y `.nvmrc`. Postgres 17 en `config.toml` |
| DP-10 | ¿De dónde sale `.env.test`? | **A)** Lo genera `npm run test:env` a partir de `supabase status`; no se versiona. Pros: funciona con cualquier versión de la CLI y con los puertos cambiados. Contras: un paso más. **B)** Se versiona con las claves locales conocidas. Pros: cero pasos. Contras: se rompe si la CLI cambia sus claves de demo o el formato de clave publicable o secreta | A (media) | Lo genera `npm run test:env` con `supabase status`, sin versionar |
| DP-11 | ¿Con qué navegador corre el proyecto de móvil? | **A)** WebKit con el perfil de iPhone de Playwright. Pros: es el motor de Safari en iOS, el que usa el usuario. Contras: más lento y algo menos estable, sobre todo en Windows. **B)** Chromium con el viewport y el user agent de iPhone. Pros: rápido y estable. Contras: no detecta fallos propios de Safari | A (media) | WebKit |
| DP-12 | ¿Cómo se prueban el MCP y el cron? | **A)** Dentro del proceso: vitest importa las funciones `POST` y `GET` de los `route.ts` y les pasa un `Request`. Pros: rápido, sin build, y permite el mock de web-push. Contras: no pasa por el router de Next. Eso lo cubre CA-61. **B)** Por HTTP contra `next start`. Pros: más real. Contras: hace falta build, no hay mock de push y es más lento | A (media). Si `mcp-handler` no funciona fuera de Next, B | Dentro del proceso; si falla, por HTTP |
| DP-13 | ¿Se endurece `uploadedFile` frente a rutas con `..` (p. ej. `u1/../u2/a.pdf`)? | **A)** Sí: devuelve null si la ruta tiene un segmento `..`, `.` o una barra invertida (una línea en `form.ts`). **B)** No: Storage trata la clave como un texto literal, y RLS mira el primer segmento. El test documenta que hoy se acepta | A (media). Es barato y cierra la duda sin depender de cómo normalice las rutas Storage | Sí |
| DP-14 | ¿Qué se hace con lo que destapen los tests? | **A)** Se arregla dentro de la 002 si es de testabilidad o de una o dos líneas sin cambiar el comportamiento visible; lo demás se apunta en el backlog y el test se marca como `it.fails` con la referencia. Para una migración que no aplica en limpio: se edita **solo** si el cambio no altera el esquema resultante en producción (p. ej. `if not exists`), y se registra como una decisión que matiza la regla de CLAUDE.md. **B)** Se arregla todo en la 002. **C)** No se arregla nada: solo se documenta | A (baja). Depende mucho de lo que salga; conviene revisarlo con el usuario caso por caso | Se arregla lo pequeño (p. ej. `..` en `uploadedFile`, tabla en `setFlag`); lo grande va al backlog con `it.fails`; las migraciones, solo con cambios que no alteren el esquema de producción |
| DP-15 | ¿Qué ejecuta `npm test`? | **A)** Unit e integración (los dos proyectos de vitest); `test:unit` para el ciclo rápido y `test:all` = lint + tsc + unit + integ + e2e. Pros: lo que suelen ejecutar los agentes cubre RLS. Contras: sin Docker, falla (con un mensaje claro). **B)** Solo unit | A (media) | Unit + integración |
| DP-16 | ¿El build de e2e va a otra carpeta? | **A)** Sí: `distDir` desde `NEXT_DIST_DIR` (p. ej. `.next-e2e`) en `next.config.ts`; por defecto, `.next`. Pros: un build con las claves de producción incrustadas nunca sirve en e2e, y `E2E_SKIP_BUILD` es seguro. Contras: toca la configuración de producción (una línea). **B)** No: Playwright siempre reconstruye en `.next`. Contras: más lento en local y deja en `.next` un build con las URL locales | A (media) | Sí, `distDir` desde `NEXT_DIST_DIR` |
| DP-17 | ¿Se aceptan estas dependencias de desarrollo nuevas? | `vitest`; `@vitest/coverage-v8` (solo si DP-7 ≠ A, o para el informe opcional); `@playwright/test`; `@axe-core/playwright` (si DP-3 ≠ B); `supabase` (la CLI, con versión fijada); `pg` y `@types/pg` (para leer el catálogo de Postgres en CA-34 y CA-35; la alternativa es `postgres`) | Sí a todas (media). Todas son de desarrollo y no llegan al bundle | Sí, las propuestas (vitest, @playwright/test, @axe-core/playwright, supabase CLI fijada, pg, @types/pg; coverage-v8 opcional) |
| DP-18 | ¿Dónde viven los tests? | **A)** Los unitarios junto al código (`src/**/x.test.ts`) y los de integración y e2e en `tests/integ` y `tests/e2e`. **B)** Todos en `tests/`. **C)** Todos junto al código | A (media). El test de la lógica se ve al lado de lo que prueba, y los de integración y e2e no son de un archivo concreto. Los archivos `*.test.ts` dentro de `src/app` no son rutas para Next, pero aun así se evita ponerlos ahí | Unit junto al código; integración y e2e en `tests/` |
