# Spec 008 — Quitar las flashcards

> Estado: implementada (lint y tipos en verde; migración, integración y e2e sin ejecutar) · Fecha: 2026-12-01 · Backlog: #11 · Rama: `feat/008-quitar-flashcards`

## 1. Resumen
Las flashcards no van a servir (decisión del usuario). Se quita todo lo que existe de ellas: la pestaña **Estudios › Flashcards** (`/estudios/flashcards`), la sesión de repaso (`/estudios/repasar/[id]`), la creación y puntuación de tarjetas, la tabla de la base de datos, el tipo «flashcards» del plan de exámenes y la librería de repetición espaciada (`ts-fsrs`). El resto de Estudios (asignaturas, plan, exámenes, tipos de ejercicio, tandas, tiempo y historial) queda como está. Para el dueño y su pareja.

## 2. Idea detallada
Hoy las flashcards están en cinco sitios. Esto es lo que pasa con cada uno:

| Dónde está hoy | Qué pasa |
|---|---|
| Pestaña **Flashcards** en Estudios (barajas por asignatura, «Nueva tarjeta») | Desaparece. Quedan Asignaturas · Plan · Exámenes · Historial |
| Sesión de repaso `/estudios/repasar/[id]` (girar, puntuar, FSRS) | Desaparece |
| Tabla `flashcards` (tarjetas y estado FSRS) | Se queda en la base de datos sin usar (DP-1) |
| Tipo de tarea «Flashcards» del plan de exámenes | Se quita del todo (DP-2). «Repasar» se queda |
| Librería `ts-fsrs` | Se quita de `package.json` |

**Lo que no cambia:** el tiempo de estudio ya registrado (no guarda de qué fue), las tandas de práctica, los tipos de ejercicio, «Pedir a Claude» y las tareas del plan con tipo «repasar».

**Errores y casos raros:**
- Quien tenga abierta o guardada la dirección vieja (`/estudios/flashcards`) verá la página de «no encontrada» (DP-3).
- Una tarea del plan ya creada con tipo «flashcards» no se pierde: pasa a «repasar».
- Si Claude, desde un chat antiguo, intenta crear una tarea de tipo «flashcards», recibe un error claro con los tipos válidos.

## 3. Criterios de aceptación
| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | la pantalla de Estudios | se abre | las pestañas son Asignaturas · Plan · Exámenes · Historial, sin Flashcards | e2e |
| CA-2 | las direcciones `/estudios/flashcards` y `/estudios/repasar/[id]` | se visitan | dan «no encontrada» (DP-3) | e2e |
| CA-3 | `deleteRow` | recibe la tabla `flashcards` | la rechaza como cualquier tabla fuera de su lista | integ |
| CA-4 | la base de datos de cero y con datos del esquema anterior | se aplican todas las migraciones | la tabla `flashcards` sigue (DP-1) y el test de RLS de todas las tablas pasa | integ |
| CA-5 | el catálogo `STUDY_TASK_KINDS` y el enum `study_task_kind` | se comparan | coinciden y no incluyen «flashcards» (DP-2) | unit + integ |
| CA-6 | una tarea del plan creada con tipo «flashcards» antes de la migración | se aplica la migración | queda como «repasar» y sigue saliendo en Plan, Hoy y Calendario | integ |
| CA-7 | `crear_plan_estudio` por MCP | se llama con tipo «flashcards» | falla con un error que lista los tipos válidos | integ |
| CA-8 | el mensaje de «Pedir el plan a Claude» y la descripción de `crear_plan_estudio` | se leen | no mencionan flashcards | unit |
| CA-9 | el código y las dependencias | se compila y se pasa el lint | no queda ningún import de `ts-fsrs`, ni de `Flashcard`, `Review`, `getDecks` o `getDueCards` | build + lint |
| CA-10 | una tanda de práctica y el cronómetro de estudio | se usan | funcionan igual (el flujo de tandas de `estudios-directo` pasa) | e2e |

## 4. Fuera de alcance
- Quitar el tipo de tarea «repasar» ni los días de repaso del plan.
- Quitar la columna `settings.ai` (su valor por defecto menciona «flashcards», pero nada la lee desde que se quitó Gemini, D-022).
- Borrar el tiempo de estudio ya registrado en sesiones de repaso (no guarda la pantalla de origen).
- Sustituir las flashcards por otra cosa (por ejemplo, la idea «flashcards de los fallos» de `pendiente.md`: se borra de la lista).

## 5. Cómo se implementaría
- **Enfoque:** borrado, sin código nuevo. Una migración y la limpieza de todo lo que dependía de la tabla.
- **Se borra:**
  - `src/app/(app)/estudios/(tabs)/flashcards/` y `src/app/(app)/estudios/repasar/[id]/`.
  - `features/estudios/components/review.tsx`.
- **Se quita de dentro de un archivo:**
  - `createFlashcard`, `reviewFlashcard` y el `scheduler` de FSRS en `features/estudios/actions.ts`.
  - `FlashcardFields` en `components/fields.tsx`.
  - `getDecks` y `getDueCards` en `queries.ts`.
  - El tipo `Flashcard` en `lib/types.ts` se queda, marcado como sin uso (la tabla sigue).
  - `"flashcards"` en la lista de tablas de `features/common/actions.ts`.
  - La pestaña en `estudios/(tabs)/layout.tsx`.
  - `flashcards` en `STUDY_TASK_KINDS` (`lib/constants.ts`) y en el texto de `crear_plan_estudio` (`features/mcp/tools.ts`).
- **Dependencias:** `npm uninstall ts-fsrs`.
- **Tests:**
  - Se quita el recorrido «tarjeta nueva y repaso» (CA-14 y CA-15) de `tests/e2e/flujos/estudios-directo.spec.ts`; la tanda se queda.
  - Se añaden CA-3 a CA-8.
- **Documentación:** `CLAUDE.md` (tabla de fases, stack, estructura, sección «Estudios», `ts-fsrs`, tipos del plan), `pendiente.md` y una decisión nueva en `docs/decisiones.md`.
- **Alternativas descartadas:** dejar la pestaña oculta (código muerto que hay que mantener) y borrar la tabla (el usuario prefiere dejarla: no molesta).

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `20261204000000_quitar_flashcards.sql` (no se edita ninguna aplicada):
  1. Cambia las tareas de `study_tasks` con tipo `flashcards` a `repasar`.
  2. Rehace el enum `study_task_kind` sin `flashcards` (Postgres no permite quitar un valor de un enum): crea el tipo nuevo, cambia la columna con `using`, borra el viejo y le pone el nombre.
- **Base de datos:** la tabla `flashcards` no se toca; su fila mínima sigue en `tests/support/tables.ts`.
- **API:** se quitan dos Server Actions. El esquema de entrada de `crear_plan_estudio` pierde un valor (los chats antiguos de Claude que lo usen recibirán el error de CA-7).
- **Orden de despliegue:** primero desplegar el código (ya no toca la tabla) y después aplicar la migración en Supabase. Al revés, durante unos minutos fallaría la pestaña vieja.

## 7. Choques con la app actual
- **D-022** conservó los datos de lo generado por Gemini «sin migración»; aquí también se conserva la tabla (DP-1).
- `CLAUDE.md` dice «una migración por fase» y la fase 5 habla de flashcards por tema: ya estaba desactualizado desde D-022 y se aclara.
- El test `catalogos.test` (enum ↔ catálogo) y el de RLS (todas las tablas) fallarían si se quita una parte y no la otra: van juntas en la misma rama.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Queda una tabla sin uso en la base de datos | Segura | Muy bajo | Anotado en CLAUDE.md; se puede borrar con otra migración cuando se quiera |
| La migración en producción falla a medias al rehacer el enum | Baja | Medio | Todo en una transacción; probarla en el Supabase local con tareas de tipo `flashcards` |
| Un chat antiguo de Claude sigue creando tareas «flashcards» | Media | Bajo | Error claro con la lista de tipos válidos (CA-7); reconectar el conector |
| Desplegar después de la migración deja la pestaña rota un rato | Media | Bajo | Orden de despliegue de la sección 6 |

## 9. Requiere diseño
**no**: solo se quita una pestaña; las demás ocupan su sitio.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 5/10 | Quita una pestaña que no usa y deja Estudios más claro |
| Impacto en el objetivo del proyecto | 6/10 | Menos código y menos cosas que mantener |
| Urgencia / desbloquea otras | 3/10 | Nada depende de ello |
| **Importancia** (media) | **4,7/10** | (5 + 6 + 3) / 3 |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **8/10** | Unas horas: borrar, una migración y ajustar tests |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,8** | (4,67 × 2 + 8) / 3 = 5,78 |

## 11. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Qué se hace con las tarjetas ya creadas? | Borrar la tabla · dejarla en la base de datos sin usar | Borrarla: dejarla obliga a mantener su fila de test y su política de RLS sin que nada la use (media-alta) | Dejarla: no molesta |
| DP-2 | ¿Qué pasa con el tipo de tarea «flashcards» del plan? | Quitarlo del todo y pasar las tareas viejas a «repasar» · dejarlo en la base de datos pero no en la app · dejarlo todo | Quitarlo del todo: así el catálogo y el enum siguen iguales y Claude no puede proponerlo (media) | Que desaparezca (cree que no hay tareas creadas) |
| DP-3 | ¿Qué ven quienes abran la dirección vieja? | Página de «no encontrada» · redirigir a `/estudios` | «No encontrada»: solo la usan el dueño y su pareja, y no hay enlaces desde fuera (media) | Página de «no encontrada» |
