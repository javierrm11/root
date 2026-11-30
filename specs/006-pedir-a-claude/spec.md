# Spec 006 — Pedir a Claude con formulario, abrirlo y reutilizar peticiones

> Estado: aprobada · Fecha: 2026-11-30 · Backlog: #10 · Rama: `feat/006-pedir-a-claude`

## 1. Resumen
Los botones «Pedir a Claude» dejan de copiar un mensaje fijo. Abren un formulario donde eliges qué quieres (selectores y texto libre), montan un mensaje a medida para esa asignatura, tema, ejercicio o idea, y **abren Claude con él escrito**. Cada petición se guarda para repetirla o retocarla. Para el dueño y su pareja, en Windows, iPad e iPhone.

## 2. Idea detallada
1. Tocas **«Pedir a Claude»** y se abre una hoja con las opciones de esa pantalla:

| Dónde | Opciones |
|---|---|
| Tema (tipos de ejercicio) | qué boletines o ejercicios mirar |
| Tipo de ejercicio · guía | nivel (resumida, normal, muy explicada), nº de ejemplos resueltos, con figuras |
| Tipo de ejercicio · tanda | test o desarrollo, nº de ejercicios (1–15), dificultad, centrarse en mis fallos, con figuras |
| Plan de exámenes | desde qué día, días libres, carga por día |
| Idea de proyecto | en qué fijarse |
| Asignatura (nuevo) | «lo que quieras» sobre esa asignatura |

   Todas tienen **«Algo más»** (texto libre) y enseñan el mensaje resultante antes de abrir.
2. Arriba salen **«Usados antes»** de ese tipo de petición: al tocar uno se rellena el formulario, y puedes cambiar lo que quieras. Sirven en cualquier asignatura o ejercicio: se guarda lo que elegiste, no los ids.
3. **«Abrir en Claude»**: copia el mensaje, guarda la petición y abre Claude (Windows y Mac: app de escritorio; iPad e iPhone: claude.ai). Pulsas enviar.
4. Al guardar Claude el resultado llega el aviso (también para guías y tipos), y la pantalla se actualiza al volver.

**Errores:** si Claude no se abre o no sale el texto, el mensaje está copiado y la hoja lo dice. Sin conexión, la petición no se guarda pero se puede copiar.

## 3. Criterios de aceptación
| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | cada tipo de petición y sus opciones | se monta el mensaje | empieza por «Con root:», incluye nombres e ids, las opciones elegidas, «Algo más» y nombra las herramientas MCP correctas, que existen | unit |
| CA-2 | Windows, Mac, iPad (se identifica como Mac táctil) e iPhone | se calcula el enlace | `claude://claude.ai/new?q=` en Windows y Mac, `https://claude.ai/new?q=` en iPad e iPhone, con el texto codificado | unit |
| CA-3 | un mensaje de más de 14 000 caracteres | se monta | «Algo más» tiene tope y el enlace nunca lo supera | unit |
| CA-4 | una hoja rellenada | se pulsa «Abrir en Claude» | se guarda la petición y sale en «Usados antes» | integ + e2e |
| CA-5 | una petición igual a una guardada | se vuelve a usar | no se duplica: sube la primera | integ |
| CA-6 | un «usado antes» | se toca | el formulario queda con esas opciones y texto, y el mensaje usa el contexto de la pantalla actual | e2e |
| CA-7 | un «usado antes» | se borra | desaparece | integ |
| CA-8 | peticiones de A | B entra | no las ve ni las cambia | integ |
| CA-9 | `guardar_guia` y `guardar_tipos_ejercicio` | Claude guarda | hay aviso con enlace a esa pantalla | integ |

## 4. Fuera de alcance
- Enviar el mensaje solo, scripts o automatizar claude.ai (lo prohíben las condiciones de Anthropic).
- Volver a la app sin tocar el aviso.
- Usar la API de Claude o Gemini para esto.
- Compartir peticiones entre usuarios.

## 5. Cómo se implementaría
- **Enfoque:** un componente `AskClaude` (hoja con formulario) que sustituye a los `CopyButton` de peticiones; los mensajes se montan en un módulo puro y compartido (`features/claude/prompts.ts`), que absorbe `CLAUDE_PROMPTS` e `ideaReviewPrompt`.
- **Backend:** acciones para guardar y borrar peticiones; aviso en `guardar_guia` y `guardar_tipos_ejercicio`.
- **Frontend:** hoja con `ChoicePills`, `Field` y `Textarea`; refresco inmediato al volver tras abrir Claude.
- **Alternativas descartadas:** guardar en el navegador (no se compartiría entre Windows y iPad).

## 6. Cambios en datos y API
- **Base de datos:** tabla `claude_requests` (de `private.owned`): `kind`, `options` jsonb, `extra` texto, `used_at`; fila mínima en los tests.
- **API:** Server Actions nuevas. Las herramientas MCP no cambian de entrada.

## 7. Choques con la app actual
- La decisión «los mensajes se copian» (fases 6 y 7, spec 001) pasa a «se abren en Claude, y además se copian».
- Los tests actuales del botón «Pedir a Claude» y del portapapeles habrá que adaptarlos.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| En iPad el texto no sale escrito (sin documentar; en iPhone sí) | Media | Bajo | Siempre se copia |
| En Windows sin la app de escritorio, el enlace no hace nada | Media | Medio | Enlace «Abrir en la web» en la hoja |
| Anthropic cambia el enlace | Media | Bajo | Está en una sola función |

## 9. Requiere diseño
**no**: hojas y controles que ya existen.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 9/10 | Se usa cada vez que se pide algo |
| Impacto en el objetivo del proyecto | 8/10 | Hace cómodo estudiar con Claude |
| Urgencia / desbloquea otras | 5/10 | |
| **Importancia** | **7,3/10** | |
| **Esfuerzo** | **6/10** | Alrededor de un día |
| **Prioridad** | **6,9** | |

## 11. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿A qué botones afecta? | Todos (estudios, plan e ideas) · solo ejercicios | Todos: se comporta igual en toda la app (alta) | Solo Estudios |
| DP-2 | ¿Cómo se guardan los usados? | Los 10 últimos de cada tipo · además poder fijar favoritos | Ambos: los últimos y una estrella para fijar los buenos (media) | Las 10 últimas de tipos de ejercicio (con sus guías) y de tandas; sin favoritos |
