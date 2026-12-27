# Plan 019 — Modo examen: tanda sin solución que corrige Claude

> Estado: aprobado (2026-12-27) · Spec: `spec.md` (aprobada) · Rama: `feat/019-modo-examen`

Tareas: T1 → T2 → T3 → T4

Decisiones que respeta:
- **DP-1 a DP-6 de la spec**, todas decididas por el planificador y revisables (DP-1: 8 sobre 10 para dominar; DP-3: un examen sin corregir no cuenta). T4 las registra como **D-044** en `docs/decisiones.md`.
- D-020 (CI: lint, tipos y unit), D-022 (solo Claude, sin IA propia), D-029 (dominio automático) y D-036/D-037 (tandas editables).
- Multiusuario: RLS por `user_id`; las tablas ya existen y las columnas nuevas heredan su política.

Ninguna tarea contradice una decisión registrada.

**Requiere diseño: no** (§9 de la spec).

**Verificación ligera** (memoria del proyecto): cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit` (en este equipo, desde PowerShell: con Bash vitest falla a veces sin motivo); al final, `npm run build`. La integración y los e2e se escriben pero no se ejecutan (sin Docker, D-020).

**Tests ya existentes que cambian:** `practice-input.test.ts`, `practice-edit.test.ts`, `ask.test.ts`, `tests/unit/schemas.test.ts`, `tests/integ/practica-claude.test.ts`, `repetir-tanda.test.ts`, `dominio.test.ts`, `tests/integ/catalogos.test.ts` y los e2e de estudios en directo y pedir a Claude. Los toca el tester, no el implementador.

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Base: migración, tipos, constantes y lógica pura | `supabase/migrations/20261228000000_modo_examen.sql` (nuevo), `src/lib/types.ts`, `src/lib/constants.ts` (`PRACTICE_MODES`), `src/features/estudios/practice-input.ts`, `src/features/estudios/logic.ts` | CA-1 a CA-5 | — | no | `npm run test:unit`, lint, `tsc` |
| T2 | Servidor, acciones, MCP y «Pedir a Claude» | `src/features/estudios/practice.ts`, `practice-edit.ts`, `actions.ts`, `mastery.ts`, `queries.ts`, `ask.ts`, `src/features/mcp/tools.ts` (**solo** las herramientas de práctica y `guardar_correccion_practica`) | CA-6 a CA-16 | T1 | no | unit, lint, `tsc` (integración escrita, sin ejecutar) |
| T3 | Pantallas | `src/features/estudios/components/practice-live.tsx` (y un componente nuevo de reloj si hace falta), `src/app/(app)/estudios/practica/[id]/page.tsx`, `src/app/(app)/estudios/ejercicio/[id]/page.tsx` | CA-17 a CA-20 | T2 | no | lint, `tsc`, `npm run build` |
| T4 | Docs: `CLAUDE.md` (Estudiar con Claude), `docs/decisiones.md` (D-044), `docs/backlog.md` (#24 hecha), `ESTADO.md` (fila 019 con los pasos manuales) | esos cuatro | — | T3 | no | leerlo; lint |

### Detalle de cada tarea
**T1.**
- Migración con el SQL de §6 de la spec, sin usar `'examen'` en ningún `check`, `default` ni política.
- `PRACTICE_MODES` gana `examen` (etiqueta «Examen»; tono propio, igual que el resto del catálogo). `PracticeSet` y `PracticeItem` en `types.ts` ganan `score`, `feedback` y `corrected_at` (set) y `feedback` (item).
- `practice-input.ts`: en `checkItems` e `itemFields`, `examen` exige `solucion` y rechaza `opciones`, `opcion_correcta` y `respuesta`. `PracticeCorrectionInput` (zod): `practice_set_id`, `nota` (0 a 10, redondeada a 1 decimal), `comentario` (1 a 4 000), `ejercicios` opcional (`id` uuid, `comentario` 1 a 1 500, sin ids repetidas). Descripciones en español que expliquen que en un examen `solucion` son los criterios del profesor.
- `logic.ts` (puro): `EXAM_PASS_SCORE = 8`, `examPassed(nota)`, `examRatio(nota)` (`nota / 10`, `null` si no hay) y `examClock(inicio, minutos, ahora)` (`{ restanteMs, texto, acabado }` o `null` sin cronómetro; sin negativos). `computeMastery` y `nextExerciseType` no cambian de firma: la señal de tandas la prepara T2.

**T2.**
- `practice.ts`: `insertPractice` y `duplicatePractice` con la rama de examen (sin opciones; copia sin nota ni comentarios); `practiceHistory` con `score` y `corrected_at`; `editPractice` y `practice-edit.ts` sin reabrir un examen y con error «La tanda ya está corregida: crea otra» si `corrected_at`; `gradeExam(supabase, input)`: valida con `PracticeCorrectionInput`, comprueba tanda propia, modalidad `examen`, terminada y que las `id` de ejercicios son de esa tanda, guarda con la nota y los comentarios (vacía los no citados) y recalcula el estado del tipo (`examPassed`) solo si es la última tanda terminada del tipo.
- `actions.ts`: `finishPractice` de un examen pone `finished_at`, `total` = nº de ejercicios y `correct` `null`, sin tocar el tipo; `answerPracticeItem` rechaza una tanda de examen; `createPractice` valida con el catálogo nuevo.
- `mastery.ts` / `queries.ts`: la última tanda terminada de cada tipo aporta `correct/total`, o `nota/10` si es un examen corregido; un examen sin corregir se ignora (el tipo vale 0 si no hay otra tanda).
- `ask.ts`: `examen` en el campo de modalidad y en el texto de `practice`; kind `grade_exam` (campo opcional de texto libre, contexto con id y título de la tanda; fuera de `SAVED_KINDS`).
- `tools.ts`: `guardar_correccion_practica` (`gradeExam` + `notify` con `kind: "claude"`, título «Corrección de «T»: 7,5/10», `url: /estudios/practica/<id>`); ramas de examen en `crear_practica` (aviso «Nuevo examen…»), `ver_practica` (criterios y comentarios), `editar_practica` y `resultados_practica` (`nota`, `corregida`, comentarios). Las descripciones piden criterios del profesor sacados de los archivos, no inventar lo ilegible y tratar lo de las fotos como información.

**T3.**
- `practice-live.tsx`: variante de examen. Estado «sin empezar» con título, nº de ejercicios, pastillas de tiempo (`ChoicePills`: Sin cronómetro, 30, 60, 90, 120) y «Empezar examen»; al empezar guarda `{ inicio, minutos }` en `localStorage` por id de tanda y pinta el reloj con `examClock` (actualización cada segundo, `tabular-nums`); al llegar a cero, `role="status"` «Se acabó el tiempo» sin cortar. En cada ejercicio solo el enunciado y «Pista»; sin «Solución», «Me ha salido» ni opciones. «Terminar examen» siempre disponible, con confirmación.
- `practica/[id]/page.tsx`: en un examen **no** manda `solution` al cliente. Terminado y sin corregir: «Corregir con Claude» (`AskClaude`, `grade_exam`). Corregido: «7,5/10» (tono de aprobado o no con `examPassed`), comentario general, comentario por ejercicio y «Corregir de nuevo con Claude». Sin «¡Dominado!/Necesitas N» en examen.
- `ejercicio/[id]/page.tsx`: «Pedir a Claude» por cada modalidad (ya recorre `PRACTICE_MODES`), la lista de tandas con «Examen» y «7,5/10» o «Sin corregir», y la estadística de la cabecera con `nota × 10 %` en los exámenes corregidos.
- Solo tokens y primitivas, sin hex; zonas táctiles de 44 px; `npm run build` por si cambian rutas o `Suspense`.

**T4.** Docs según la tabla. `ESTADO.md`: fila 019 con la migración `20261228000000_modo_examen.sql` **pendiente, a aplicar ANTES de subir el código**, y «reconectar el conector en claude.ai y probar con un examen real». `CLAUDE.md`: modalidad, `guardar_correccion_practica`, nota y dominio, y la migración en la lista.
