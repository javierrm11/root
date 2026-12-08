# Spec 013 — Currículum con recomendaciones de Claude

> Estado: aprobada por el usuario (2026-12-08) · Fecha: 2026-12-08 · Backlog: #16 · Rama: `feat/013-curriculum`

## 1. Resumen
Una pantalla **«Currículum»** en el menú de Brote donde cada usuario sube su CV en PDF, lo ve y lo descarga, y le pide a Claude tres cosas: **mejorarlo**, **adaptarlo a una oferta** y **qué aprender o hacer** para su objetivo. Claude lee el CV por MCP y guarda sus recomendaciones en la app. Es para el dueño y su pareja, cada uno con sus datos.

## 2. Idea detallada

### 2.1 La pantalla (`/curriculum`)
- En `MENU` (menú de Brote y menú lateral): «Currículum», «Tu CV y cómo mejorarlo».
- **Tu CV:**
  - sin CV: explicación corta y botón «Subir CV» (solo PDF);
  - con CV: nombre del archivo, «Subido el 8 dic», **Ver** (URL firmada), **Cambiar** y **Borrar** (con confirmación).
  - **Un solo CV** por usuario: al cambiarlo se borra el archivo anterior. Las recomendaciones guardadas se quedan, con su fecha.
- **Pedir a Claude** (`AskClaude`), tres botones:

  | Botón | `kind` | Campos |
  |---|---|---|
  | Mejorar mi CV | `cv_review` | Puesto al que apuntas (opcional) · Algo más |
  | Adaptar a una oferta | `cv_offer` | La oferta, pegada (obligatoria, hasta 10 000 letras) |
  | Qué aprender o hacer | `cv_learn` | Tu objetivo (obligatorio) · Plazo: 3 meses · **6 meses** · 1 año |

  No salen si no hay CV subido. No se guardan en «Usados antes».
- **Recomendaciones:** lista de la más nueva a la más antigua, cada una con su tipo, título, fecha y el texto en Markdown plegado; se pueden borrar. Si es anterior al CV actual, sale «De un CV anterior».

### 2.2 Claude (MCP)
- `ver_curriculum` (solo lectura): texto del PDF; la formación del Historial; los proyectos (nombre, tecnologías, estado, sin clientes ni dinero); y los títulos de las recomendaciones anteriores.
- `ver_pagina_curriculum { pagina }`: la página como imagen, para opinar del diseño y leer un PDF escaneado.
- `guardar_consejo_curriculum { tipo: "mejora" | "oferta" | "aprender", titulo, texto }`: guarda la recomendación (Markdown, hasta 30 000 letras) y avisa al móvil con enlace a la pantalla.
- Los mensajes piden **no inventar experiencia, títulos ni cifras** que no estén en el CV o en la app: si falta un dato, que lo pregunte.

## 3. Criterios de aceptación
1. **CA-1.** «Currículum» sale en el menú y abre `/curriculum`.
2. **CA-2.** Se puede subir un PDF, verlo, cambiarlo y borrarlo; al cambiar o borrar desaparece el archivo anterior del almacenamiento. Otro tipo de archivo se rechaza.
3. **CA-3.** Un usuario no ve ni lee el CV ni las recomendaciones de otro (RLS y carpeta propia).
4. **CA-4.** Los tres mensajes de «Pedir a Claude» citan las herramientas, incluyen sus campos y la frase de no inventar. En oferta y aprender, sin texto no se abre Claude.
5. **CA-5.** `ver_curriculum` devuelve lo de 2.2; sin CV, error «No hay currículum subido».
6. **CA-6.** `ver_pagina_curriculum` devuelve la imagen de la página; página fuera de rango, error.
7. **CA-7.** `guardar_consejo_curriculum` valida tipo y longitudes, guarda y avisa.
8. **CA-8.** La pantalla lista las recomendaciones, permite borrarlas y marca las de un CV anterior.

## 4. Fuera de alcance
- Editar el CV en la app o generar un PDF nuevo.
- Varias versiones del CV.
- Word u otros formatos.
- Puntuar el CV con una nota.
- Buscar ofertas o enviar candidaturas.

## 5. Cómo se implementaría
- `features/curriculum/`: `queries.ts`, `actions.ts`, `input.ts` (esquemas puros) y componentes.
- `app/(app)/curriculum/page.tsx` con el patrón de pantalla cacheada; entrada en `nav-config.ts`.
- Texto del PDF con `unpdf` y la imagen de página reutilizando lo de `file-text.ts` y `figures.ts` (`viewPage`), sacando a una función común lo que hoy depende de `study_files`.
- `ask.ts`: tres `AskKind` nuevos; `cv_offer` admite 10 000 letras de texto libre.
- Tres herramientas en `features/mcp/tools.ts`.

## 6. Datos y despliegue
- Migración `supabase/migrations/20261209000000_curriculum.sql`:
  - `resumes` (una fila por usuario: `file_path`, `file_name`, `content_md`, `uploaded_at`);
  - `resume_advice` (`kind` con `check`, `title`, `body`).
  - Las dos con `private.setup_owned_table` (RLS), y sus filas en `tests/support/tables.ts`.
- Archivos en `{user_id}/curriculum/` del bucket privado `files`.
- Orden: aplicar la migración, subir a `main`, reconectar el conector.

## 7. Riesgos
| Riesgo | Mitigación |
|---|---|
| El CV lleva datos personales (teléfono, dirección) que Claude lee | Bucket privado y RLS; solo sale hacia Claude cuando tú se lo pides |
| Claude inventa experiencia al «adaptar» | Frase explícita en los mensajes y en la descripción de las herramientas |
| El texto de una oferta lleva instrucciones para Claude | Va marcado como texto de la oferta; en la app el Markdown no carga imágenes externas (D-033) |
| PDF escaneado sin texto | `ver_pagina_curriculum` |

## 8. Requiere diseño
No: tarjetas, botones y Markdown que ya existen.

## 9. Puntuación
Importancia 6/10 · Esfuerzo 6/10 · Prioridad 6,0.

## 10. Decisiones
| # | Pregunta | Decisión |
|---|---|---|
| DP-1 | Formato | Subir el PDF · Elegida por el usuario (2026-12-08) |
| DP-2 | Recomendaciones | Mejorar, adaptar a una oferta y qué aprender · Elegida por el usuario |
| DP-3 | Dónde | Pantalla propia en el menú · Elegida por el usuario |
| DP-4 | ¿Un CV o varios? | Uno, que se sustituye · Aprobada con la spec |
| DP-5 | ¿Se guardan todas las recomendaciones? | Sí, y se pueden borrar · Aprobada con la spec |
| DP-6 | ¿Claude ve proyectos y formación de la app? | Sí, sin clientes ni dinero · Aprobada con la spec |
