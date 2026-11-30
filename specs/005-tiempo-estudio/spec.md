# Spec 005 — Registro y métricas del tiempo de estudio

> Estado: aprobada · Fecha: 2026-11-30 · Backlog: #9 · Rama: `feat/005-tiempo-estudio`

## 1. Resumen
La app registrará cuánto estudias cada asignatura y cada tema: **sola** mientras estás dentro de ellos, y con un **botón** para cuando estudias fuera de la app (en papel). Enseñará el tiempo de hoy, de la semana, el total por asignatura y tema, una gráfica de las últimas semanas y lo de hoy en la pantalla Hoy. Es para el dueño y su pareja, cada uno con sus datos.

## 2. Idea detallada
**Automático**
- Cuenta mientras la app está a la vista en: una asignatura (`asignatura/[id]`), un tipo de ejercicio, una tanda de práctica o un repaso de flashcards.
- El tiempo va a un **tema** si estás en un tipo de ejercicio o una tanda suya, o en la asignatura con ese tema desplegado (si hay varios, el último que abriste). Si no hay tema, cuenta solo para la asignatura.
- Para cuando sales de esa asignatura o tema, cambias de app o apagas la pantalla. Si vuelves, **sigue sumando** al tiempo que ya tenía.
- Mientras cuenta, una pastilla discreta muestra lo que llevas hoy en esa asignatura.

**Con botón**
- En la asignatura y en cada tema: «Empezar a estudiar». Sigue contando aunque salgas de la app, hasta pulsar «Parar».
- Solo puede haber un cronómetro a la vez; se ve en Hoy y en Estudios con «Parar».
- Mientras corre, lo automático no cuenta (para no sumar dos veces).

**Métricas**
- Pestaña nueva **Estudios › Tiempo**: hoy, esta semana y total; barras por asignatura (con sus temas al desplegar); gráfica de las últimas 8 semanas; últimos registros, que se pueden borrar.
- En la asignatura: su tiempo total y el de la semana, y el tiempo junto a cada tema.
- En **Hoy**: «Hoy has estudiado 1 h 20 min».

## 3. Criterios de aceptación
| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | una lista de registros | se calculan hoy, semana, total, por asignatura, por tema y 8 semanas (Europe/Madrid, semana desde el lunes) | las cifras son correctas | unit |
| CA-2 | segundos | se formatean | «45 min», «1 h», «1 h 20 min», «menos de 1 min» | unit |
| CA-3 | una asignatura abierta y a la vista | pasa tiempo y se sale | queda un registro automático con esos segundos | e2e |
| CA-4 | el mismo tema | se sale y se vuelve a entrar | los totales suman los dos ratos | integ |
| CA-5 | la app en segundo plano | pasa tiempo | no cuenta | unit |
| CA-6 | un latido con más de 60 s, negativo o de una asignatura ajena | se guarda | se rechaza o se recorta, sin tocar datos ajenos | unit + integ |
| CA-7 | «Empezar a estudiar» en un tema | se cierra la app, se vuelve y se pulsa «Parar» | se guarda un registro manual con el tiempo transcurrido, con el tope de DP-2 | integ + e2e |
| CA-8 | un cronómetro en marcha | se intenta empezar otro | se para el anterior y se guarda | integ |
| CA-9 | un cronómetro en marcha | se está en una asignatura | lo automático no suma | unit |
| CA-10 | registros | se abre Estudios › Tiempo y Hoy | salen las cifras; borrar un registro las actualiza | e2e |
| CA-11 | un tema borrado | se miran las métricas | su tiempo sigue contando en la asignatura; al borrar la asignatura se borra todo | integ |
| CA-12 | la sesión de B | intenta ver o cambiar el tiempo de A | no puede | integ |

## 4. Fuera de alcance
- Tiempo en otros módulos (las horas de Proyectos se siguen apuntando a mano).
- Avisos, objetivos de estudio o rachas basadas en el tiempo.
- Editar la duración de un registro (solo borrarlo).
- Contar en Asignaturas, Plan, Exámenes o Historial.

## 5. Cómo se implementaría
- **Enfoque:** el navegador manda un «latido» cada 30 s (y al salir u ocultar la app) que suma segundos a un registro; el cronómetro guarda la hora de inicio y calcula al parar.
- **Backend:** `features/estudios/time.ts` (puro: sumas y formato), acciones de latido y cronómetro con `refreshRoute: false`, consultas para las métricas.
- **Frontend:** un componente cliente `StudyTracker` en las cuatro pantallas (usa `useRefreshOnLeave`), botón y pastilla del cronómetro, pestaña Tiempo con `Stat`, `ProgressBar` y `BarChart`.
- **Alternativas descartadas:** guardar solo al salir (se pierde si iOS cierra la app); calcular el tiempo a partir de las acciones (impreciso).

## 6. Cambios en datos y API
- **Base de datos:** migración con `study_sessions` (de `private.owned`): `subject_id` (cascada), `topic_id` (al borrar, `null`), `day`, `seconds` (0–86400), `source` (`auto` o `manual`), `started_at`, `ended_at` (`null` = cronómetro en marcha, único por usuario). Fila mínima en los tests.
- **API:** Server Actions nuevas. Según DP-3, una herramienta MCP de lectura.

## 7. Choques con la app actual
- «Proyectos: las horas se apuntan a mano (sin cronómetro)» es solo de Proyectos; aquí el usuario pide registro automático y cronómetro para estudiar.
- Los temas no son una pantalla propia, sino desplegables de la asignatura: hay que avisar al contador de cuál está abierto.
- La migración se aplica a mano en Supabase antes de desplegar.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| iOS mata la app sin avisar | Media | Bajo | Latido cada 30 s: se pierde como mucho eso |
| La app abierta y olvidada suma horas falsas | Media | Medio | DP-1 |
| Un cronómetro olvidado toda la noche | Media | Medio | DP-2 y borrar el registro |
| Muchas escrituras | Baja | Bajo | Una fila por visita, actualizada |

## 9. Requiere diseño
**no**: la pestaña nueva usa las tarjetas, cifras y gráfica que ya existen.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 8/10 | Idea propia: ver en qué se va el estudio |
| Impacto en el objetivo del proyecto | 7/10 | Completa Estudios con datos reales |
| Urgencia / desbloquea otras | 4/10 | No bloquea nada |
| **Importancia** (media) | **6,3/10** | |
| **Esfuerzo** | **5/10** | Entre uno y dos días |
| **Prioridad** | **5,9** | |

## 11. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | Si dejas la app abierta sin tocarla, ¿se sigue contando? | Siempre · parar tras 15 min sin tocar | Parar a los 15 min: da margen para leer y evita horas falsas (media) | Parar a los 15 min |
| DP-2 | Tope de un cronómetro olvidado | Sin tope · 4 horas | 4 horas (media) | 4 horas |
| DP-3 | ¿Claude puede ver tus tiempos? | Sí, herramienta de solo lectura · No | Sí: le sirve para hacer el plan (media) | Sí, solo lectura |

**Ya decidido por el usuario:** automático y botón; se cuenta mientras estás en el tema o la asignatura y se acumula al volver; métricas de hoy, semana, por asignatura y tema, gráfica y en Hoy.
