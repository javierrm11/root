# Spec 009 — Series personalizadas en el gym: peso y repeticiones de cada serie

> Estado: implementada (lint y tipos en verde; la migración, la integración y los e2e sin ejecutar; el boceto se saltó: el diseño sigue el de la app) · Fecha: 2026-12-01 · Backlog: #12 · Rama: `feat/009-series-personalizadas`

## 1. Resumen
Cada ejercicio de una rutina pasa a tener **su plan serie a serie**: cuántas series, y para cada una su peso, sus repeticiones (número, rango o «fallo») y su tipo (normal o calentamiento). Al empezar el entreno, esas series salen ya rellenas; durante el entreno se apunta el peso y las repeticiones reales de cada serie (como ya se hace hoy) y además se pueden **añadir y quitar series** y cambiar su tipo. Para el dueño y su pareja, cada uno con sus rutinas.

## 2. Idea detallada
**Cómo está hoy** (para no romper lo que ya funciona):
- En la rutina, cada ejercicio solo guarda *un* número de series, *un* texto de repeticiones igual para todas y el descanso. No guarda pesos y no se puede editar: solo añadir o quitar el ejercicio.
- En el entreno en directo ya se puede apuntar el peso y las repeticiones de **cada serie** (se guarda al salir del campo o al marcarla) y añadir una serie. No se puede quitar.

**Cómo queda:**
1. **En la rutina**, «Añadir ejercicio» y un nuevo «Editar» en cada ejercicio abren una hoja con la lista de series. Cada fila: tipo (normal / calentamiento), peso en kg (opcional), repeticiones («10», «6-8» o «fallo»). Botón **+ Serie** (copia la anterior) y botón para quitar cada una (de 1 a 20 series). Abajo, el descanso del ejercicio, como ahora.
2. La rutina enseña el plan resumido: «3 series · 60 × 10, 65 × 8, 70 × 6». Si todas son iguales, «3 × 8».
3. **Al empezar un entreno** desde la rutina, cada serie sale con:
   - **peso:** el de la rutina; si ese está vacío, el de la última vez que hiciste esa serie de ese ejercicio (como ahora);
   - **repeticiones:** el número de la rutina (en un rango, el primero; con «fallo», las de la última vez), y el objetivo («6-8», «fallo») visible en la fila;
   - **tipo:** el de la rutina.
4. **Durante el entreno:** apuntas el peso y las repeticiones reales de cada serie y la marcas (ya existe). Nuevo: botón para **quitar** una serie, tocar el distintivo del tipo para pasarla de normal a calentamiento y al revés, y **+ Añadir serie** (copia la última).
5. Las series de **calentamiento no cuentan** para los récords, el progreso ni el objetivo de «récord de un ejercicio».

**Errores y casos raros:**
- Peso o repeticiones vacíos: se permite (peso vacío = peso corporal, como hoy muestra «PC»).
- Repeticiones que no son número, rango ni «fallo»: la hoja avisa y no guarda.
- Quitar la última serie de un ejercicio en un entreno lo quita del entreno (DP-3).
- Las rutinas que ya existen se convierten solas: un ejercicio «3 × 8» pasa a tres series de 8 repeticiones sin peso.
- Sin conexión, la hoja no guarda y lo dice (como el resto de formularios).

## 3. Criterios de aceptación
| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | las series de un ejercicio | se resume el plan | iguales: «3 × 8»; distintas: «3 series · 60 × 10, 65 × 8, 70 × 6»; sin peso: «PC × 10» | unit |
| CA-2 | los campos de la hoja (peso con coma o punto, repeticiones, tipo) | se leen | peso `>= 0` con decimales; repeticiones «10», «6-8» o «fallo»; tipo válido; de 1 a 20 series; si algo falla, un mensaje claro | unit |
| CA-3 | una rutina | se añade un ejercicio con 3 series distintas | hay 3 filas de plan, en orden, con su peso, repeticiones y tipo | integ |
| CA-4 | un ejercicio con plan | se edita (cambiar una, quitar otra, añadir una) | el plan guardado es exactamente el de la hoja, sin series huérfanas | integ |
| CA-5 | un ejercicio de A | B intenta leerlo o cambiarlo | no puede (RLS) | integ |
| CA-6 | una rutina con plan y un historial de la última vez | se empieza el entreno | cada serie lleva el peso de la rutina, o el de la última vez si ese está vacío; las repeticiones, el objetivo y el tipo de la rutina | integ |
| CA-7 | un entreno sin rutina | se empieza | no se crea ninguna serie (como hoy) | integ |
| CA-8 | un entreno en curso | se añade una serie | copia peso, repeticiones y tipo de la última | integ |
| CA-9 | un entreno con 4 series | se quita la segunda | quedan 3, numeradas 1, 2, 3, y las de otro usuario no se tocan | integ |
| CA-10 | una serie de calentamiento hecha | se calculan récords, progreso y objetivos | no cuenta; una normal con el mismo peso sí | unit + integ |
| CA-11 | una rutina que existía antes de la migración con «3 × 6-8» y descanso 90 | se aplica la migración | tiene 3 series de «6-8», sin peso, y el descanso sigue en 90 | manual (base local con datos del esquema anterior) |
| CA-12 | la pantalla de Rutinas | se añade un ejercicio con 3 series de pesos distintos y se recarga | el plan resumido sale igual; al editar, quitar una serie y añadir otra, también persiste | e2e |
| CA-13 | un entreno desde esa rutina | se abre, se escribe el peso de cada serie, se marcan y se recarga | los pesos y las marcas persisten (lo que ya funciona hoy) | e2e |
| CA-14 | un entreno en curso | se quita una serie, se añade otra y se cambia una a calentamiento | todo persiste tras recargar | e2e |
| CA-15 | `ver` del gym por MCP (`gym`) | Claude lo lee | cada ejercicio de «hoy» trae su plan serie a serie | unit |
| CA-16 | las rutinas y entrenos de siempre | se abren tras el cambio | el e2e actual del gym (añadir ejercicio «2 × 5» y empezar) sigue pasando, adaptado al formulario nuevo | e2e |

## 4. Fuera de alcance
- Que Claude cree o cambie rutinas por MCP (hoy solo las lee).
- Descanso distinto en cada serie (sigue siendo uno por ejercicio).
- Series al fallo como tipo propio, superseries, RIR o RPE (ver DP-1).
- Subir el peso solo según lo que hiciste (progresión automática).
- Reordenar ejercicios, copiar rutinas o convertir un entreno en rutina.
- Gráficas serie a serie.

## 5. Cómo se implementaría
- **Enfoque:** el plan de cada ejercicio pasa a una tabla de series, `routine_sets`; el entreno ya tenía una fila por serie (`workout_sets`) y solo gana el tipo y el objetivo.
- **Backend** (`features/gym/actions.ts`):
  - `addRoutineExercise` crea el ejercicio y sus series.
  - `saveRoutineExercise(id, fd)` nueva: reemplaza las series del ejercicio y su descanso.
  - `startWorkout` copia las series del plan con la regla de peso y repeticiones del apartado 2.
  - `deleteSet(id)` nueva: borra la serie y renumera las demás.
  - `saveSet` acepta el tipo.
  - `bestSet`, el récord de un ejercicio y el progreso ignoran el calentamiento (`logic.ts` y `queries.ts`).
- **Lógica pura** (`logic.ts`, con unit): `readSetRows(fd)` (lee y valida las filas de la hoja), `summarizePlan(sets)` (CA-1) y `repsTarget` (ya existe).
- **Frontend:**
  - Un `SetsEditor` (componente de cliente) dentro de la hoja `FormSheet`, con filas de tipo, kg y repeticiones, y los botones **+ Serie** y quitar.
  - La lista de Rutinas gana «Editar» en cada ejercicio y el resumen del plan.
  - `WorkoutLive` gana el botón de quitar, el distintivo del tipo y el objetivo en la fila.
- **MCP:** la herramienta `gym` lee el plan por serie en vez de `sets × reps`.
- **Alternativas descartadas:** guardar el plan como `jsonb` dentro de `routine_exercises` (no se puede consultar ni proteger fila a fila como el resto) y editar el plan solo desde el entreno (la rutina no mejoraría).

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `20261205000000_series_personalizadas.sql`, en una sola transacción:
  1. Enum `set_kind` (`normal`, `calentamiento`) y su catálogo `SET_KINDS` en `constants.ts`.
  2. Tabla `routine_sets` (de `private.owned`): `routine_exercise_id` (borrado en cascada), `set_no`, `weight_kg numeric(6,2) >= 0` opcional, `reps text` (1–10 caracteres, por defecto «8»), `kind`; única por ejercicio y número de serie.
  3. `workout_sets`: columnas `kind` (por defecto `normal`) y `target_reps text`.
  4. Relleno: por cada `routine_exercises`, tantas series como su `sets`, con su `reps`.
  5. `routine_exercises.sets` y `.reps` se quitan (ver DP-2).
- **Tests de infraestructura:** fila mínima de `routine_sets` en `tests/support/tables.ts`; `set_kind` en `PAIRS` de `catalogos.test.ts`; tipos en `lib/types.ts`.
- **API:** Server Actions nuevas o cambiadas (arriba). El esquema de entrada del MCP no cambia; solo cambia lo que devuelve `gym`.
- **Orden de despliegue:** primero aplicar la migración (el código antiguo sigue funcionando si las columnas viejas no se han quitado) y después desplegar; si se quitan las columnas (DP-2), hay que desplegar justo después.

## 7. Choques con la app actual
- El e2e actual del gym añade un ejercicio con el formulario antiguo («Series» y «Repeticiones»): hay que adaptarlo (CA-16).
- Hoy, al empezar el entreno, las repeticiones salen de **la última vez primero**; con el plan por serie pasa a **la rutina primero**, para respetar lo que escribes (DP-4).
- `Hoy` y el calendario cuentan ejercicios por rutina: no cambian.
- `CLAUDE.md` describe las rutinas con «series, repeticiones y descanso» y `startWorkout`: se actualiza.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| La hoja con muchas filas es incómoda en el iPhone | Media | Medio | Filas de 44 px, teclado numérico, diseño previo (apartado 9) |
| La migración deja mal alguna rutina (por ejemplo «fallo» o rangos raros) | Baja | Medio | Se copia el texto tal cual; se prueba con una base local con datos reales antes (CA-11) |
| Quitar `sets` y `reps` es irreversible | Segura | Bajo | DP-2: dejarlas hasta comprobar en producción |
| Un entreno en curso durante el despliegue | Baja | Bajo | `workout_sets` solo gana columnas con valor por defecto |
| Quitar la última serie borra el ejercicio del entreno | Media | Bajo | DP-3, y se avisa en la pantalla |

## 9. Requiere diseño
**sí, pequeño:** la hoja del editor de series (una fila por serie en una pantalla de móvil) y la fila del entreno con el distintivo de tipo, el objetivo y el botón de quitar. Conviene verlo en un boceto antes de implementar.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 8/10 | Se usa en cada entreno y hoy la rutina no sirve para planificar pesos |
| Impacto en el objetivo del proyecto | 7/10 | Completa el módulo de gym |
| Urgencia / desbloquea otras | 4/10 | Nada depende de ello |
| **Importancia** (media) | **6,3/10** | (8 + 7 + 4) / 3 |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **4/10** | De 2 a 3 días: migración, editor de series, acciones, vista en directo y tests |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,6** | (6,33 × 2 + 4) / 3 = 5,56 |

## 11. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Qué tipos de serie hay? | Normal y calentamiento · además «al fallo» | Solo normal y calentamiento: «fallo» ya se escribe en las repeticiones, y el calentamiento es el único que cambia el cálculo de récords (media-alta) |  Lo recomendado: normal y calentamiento |
| DP-2 | ¿Qué se hace con las columnas viejas `sets` y `reps` de las rutinas? | Quitarlas en la misma migración · dejarlas sin usar un tiempo y quitarlas después | Quitarlas: dos fuentes de verdad acaban desincronizadas; la migración ya copia todo (media) |  Lo recomendado: quitarlas |
| DP-3 | ¿Se puede quitar la última serie de un ejercicio en un entreno? | Sí, y el ejercicio desaparece del entreno · no, mínimo una | Sí: hoy no hay otra forma de quitar un ejercicio que te has equivocado al añadir (media) |  Lo recomendado: sí, y el ejercicio desaparece |
| DP-4 | ¿Qué repeticiones salen al empezar el entreno? | Las de la rutina primero (si no es «fallo»), y si no, las de la última vez · como ahora, las de la última vez primero | Las de la rutina primero: es lo que has planificado para esa serie (alta) |  Lo recomendado: las de la rutina primero |
