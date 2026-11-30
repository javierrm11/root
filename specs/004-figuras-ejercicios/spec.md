# Spec 004 — Imágenes de Claude en guías y ejercicios

> Estado: aprobada · Fecha: 2026-11-30 · Backlog: #8 · Rama: `feat/004-figuras-ejercicios`

## 1. Resumen
Claude podrá poner imágenes PNG en las guías y en las tandas de un tipo de ejercicio, de dos maneras: **recortando** una figura de un PDF del boletín (A) o **dibujándola** en SVG, que la app convierte a PNG (B). Las imágenes se guardan en el almacenamiento privado de cada usuario. Es para el dueño y su pareja, porque hoy Claude solo puede escribir texto y fórmulas y muchos ejercicios (grafos, árboles, gráficas) no se entienden sin la figura.

## 2. Idea detallada
**A. Recorte del boletín**
1. Claude llama a `ver_pagina` (archivo y número de página) y **ve** esa página como imagen.
2. Llama a `guardar_figura_recorte` con el tipo de ejercicio, el archivo, la página, el rectángulo (en fracciones de 0 a 1) y una descripción.
3. La app recorta la figura a PNG, la guarda y devuelve el texto `![descripción](figura:<id>)`.

**B. Dibujo propio**
1. Claude llama a `guardar_figura_dibujo` con el tipo de ejercicio, el SVG y una descripción.
2. La app lo convierte a PNG (fondo blanco), lo guarda y devuelve el mismo tipo de texto.

**Uso.** Claude pega ese texto donde quiera la imagen: en `guardar_guia`, o en el enunciado, las opciones, la pista o la solución de `crear_practica`. La app muestra la imagen a lo ancho de la tarjeta, también en modo oscuro (sobre fondo blanco).

**Errores (los ve Claude):** archivo o tipo inexistente o ajeno («No encontrado»); el archivo no es PDF ni imagen; la página no existe; rectángulo fuera de la página o demasiado pequeño; SVG no válido, demasiado grande (más de 100 000 caracteres) o con referencias externas. En todos, no se guarda nada.

**Imagen que falta** (borrada o de otro usuario): se ve la descripción en texto, sin romper la pantalla.

**Mensaje «Pedir a Claude»:** los de la guía y la tanda añaden que, si el ejercicio tiene figura, la ponga.

## 3. Criterios de aceptación
| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | un PDF propio de 2 páginas | `ver_pagina` de la página 1 | devuelve una imagen PNG de esa página (contenido MCP de tipo imagen) con su número y el total | integ |
| CA-2 | un archivo ajeno, una página 3 o un `.zip` | `ver_pagina` | error claro y nada guardado | integ |
| CA-3 | un PDF propio y un tipo de ejercicio propio | `guardar_figura_recorte` con un rectángulo válido | hay un PNG en `<userId>/figuras/`, una fila en `study_figures` y se devuelve `![desc](figura:<id>)` | integ |
| CA-4 | un rectángulo con valores fuera de 0–1, que se sale de la página o de tamaño menor que 0,02 | se valida | se rechaza | unit |
| CA-5 | un SVG con un círculo y texto | `guardar_figura_dibujo` | se guarda un PNG no vacío cuyo texto se ha pintado (cambia respecto al mismo SVG sin texto) | integ |
| CA-6 | un SVG con `<script>`, `<foreignObject>`, un `href` que no empiece por `#` o `data:image/`, `url(http…)`, o más de 100 000 caracteres | se valida | se rechaza | unit |
| CA-7 | una guía y una tanda con `figura:<id>` | se abren en la app | la imagen sale con su descripción como texto alternativo | e2e |
| CA-8 | un `figura:<id>` inexistente o de otro usuario | se abre la pantalla | sale la descripción y no hay imagen ni error | unit + e2e |
| CA-9 | la sesión de B | intenta leer, usar o borrar una figura de A | no puede (RLS y Storage) | integ |
| CA-10 | un tipo de ejercicio con figuras | se borra el tipo, su tema o su asignatura | se borran sus filas y sus archivos de Storage | integ |
| CA-11 | `MCP_TOOLS` y los mensajes de la guía y la tanda | se revisan | están las tres herramientas y los mensajes hablan de las figuras | unit |

## 4. Fuera de alcance
- Imágenes por enlace de internet o subidas en bruto desde el chat.
- Subir, editar o borrar figuras a mano desde la app.
- Imágenes en resúmenes de tema, flashcards, ideas u otros módulos.
- Botones de Gemini.
- Limpiar figuras que se queden sin usar al rehacer una guía (se borran con el tipo).

## 5. Cómo se implementaría
- **Enfoque:** `@napi-rs/canvas` (nueva dependencia) renderiza páginas de PDF (con `unpdf.renderPageAsImage`), recorta y convierte SVG a PNG. Markdown resuelve `figura:<id>` a una URL firmada.
- **Backend:** `features/estudios/figures.ts` (render, validación y guardado), tres herramientas en `features/mcp/tools.ts`, la ruta MCP admite respuestas con imagen, y las acciones de borrado quitan los archivos.
- **Frontend:** `components/ui/markdown.tsx` recibe un mapa `id → URL` y solo transforma el esquema `figura:`; las pantallas de tipo de ejercicio y tanda lo cargan; estilo `.md img`.
- **Shared:** esquemas zod del recorte y del dibujo.
- **Alternativas descartadas:** enviar el PNG en base64 desde el chat (carísimo y limitado); guardar el SVG tal cual (riesgo de código); URL firmada dentro del Markdown (caduca en 1 h).

## 6. Cambios en datos y API
- **Base de datos:** migración `20261201000000_figuras.sql` con la tabla `study_figures` (de `private.owned`): `exercise_type_id` (FK, cascada), `storage_path` (único), `description`, `source` (`recorte` o `dibujo`). Su fila mínima en `tests/support/tables.ts`.
- **API:** tres herramientas MCP nuevas (`ver_pagina`, `guardar_figura_recorte`, `guardar_figura_dibujo`). Ninguna existente cambia de entrada.

## 7. Choques con la app actual
- La ruta MCP hoy solo devuelve texto: hay que admitir imágenes.
- `react-markdown` elimina esquemas desconocidos: hace falta un `urlTransform` que permita solo `figura:` además de los normales.
- La decisión «las guías y las tandas son solo de Claude» se respeta.
- La migración hay que aplicarla a mano en Supabase **antes** de desplegar, y reconectar el conector.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| En Vercel no hay fuentes y el texto de los dibujos sale vacío | Alta | Alto | Incluir una fuente libre en el repo y registrarla (DP-1) |
| `@napi-rs/canvas` no carga o supera el límite en Vercel | Media | Alto | Es la vía que soporta `unpdf`; probar en un despliegue antes de darlo por hecho |
| Claude calcula mal el rectángulo | Media | Bajo | Ve la página antes; puede repetir el recorte |
| PDF muy grande agota memoria o tiempo | Media | Medio | Una página por llamada, ancho máximo de 1400 px, `maxDuration` ya es 300 |
| Cada `ver_pagina` consume contexto en el chat | Alta | Bajo | Solo se pide la página que hace falta |

## 9. Requiere diseño
**no**: solo aparecen imágenes dentro del Markdown que ya existe.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 8/10 | Muchos ejercicios dependen de la figura |
| Impacto en el objetivo del proyecto | 7/10 | Completa el método de estudio con Claude |
| Urgencia / desbloquea otras | 5/10 | No bloquea nada |
| **Importancia** (media) | **6,7/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **6/10** | Alrededor de un día; el riesgo está en Vercel |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **6,4** | |

## 11. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | Fuente para el texto de los dibujos | DejaVu Sans · Plus Jakarta Sans | DejaVu Sans: trae letras griegas y símbolos matemáticos (media) | DejaVu Sans |
| DP-2 | ¿De dónde se recorta? | Solo PDF · PDF y fotos subidas | PDF y fotos: cuesta casi nada más (media) | PDF y fotos |

**Ya decidido por el usuario:** recorte del boletín y dibujo propio, imágenes PNG, y se puede tocar la base de datos.
