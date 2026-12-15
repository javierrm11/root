# Spec 017 — Ofertas: solo las de 7 días, correo para enviar el CV y CV adaptado en texto

> Estado: aprobada (2026-12-14) · Fecha: 2026-12-14 · Backlog: #20 · Rama: `feat/017-ofertas-ajustes`

## 1. Resumen
Tres ajustes sobre «Empleo › Ofertas» (spec 016), pedidos por el usuario tras probarla:
1. **Solo ofertas de los últimos 7 días**: Claude no puede guardar una más vieja, la lista solo enseña las de esa ventana, y hay filtros por antigüedad y un orden por «Más nuevas».
2. **Un correo listo por cada oferta**: asunto y texto para mandar el currículum a la empresa (más la dirección a la que se manda), que Claude rellena sobre todo con las ofertas que encuentra en el correo.
3. **El CV adaptado ya no es un PDF guardado en la app**: la app solo guarda el **texto** del CV adaptado. El PDF lo crea Claude en el chat, a partir de tu CV original y su diseño, y lo descargas del chat. Se quita de la app el generador de PDF y su dependencia, para no gastar Storage.

## 2. Idea detallada

### 2.1 Solo los últimos 7 días
- **Fecha de publicación obligatoria.** `guardar_ofertas`: `publicada` (`YYYY-MM-DD`) pasa a ser **obligatoria** en las ofertas de portales y del correo (en el correo, el día del mensaje). Debe estar entre **hace 7 días y hoy** (hora de Madrid): una más vieja se rechaza («La oferta es de hace más de 7 días: solo se guardan las de los últimos 7»), y una futura también. Las de fuente `telefono` (una llamada que preparas, sin fecha de publicación) no la necesitan: su fecha es el día en que se guardan. Como siempre, si una oferta no vale no se guarda ninguna del lote y el error lleva su posición.
- **Fecha efectiva** de una oferta: `posted_on` o, si no la tiene (las de la spec 016 y las de teléfono), el día en que se guardó. Es la que cuenta para la ventana, el orden y la etiqueta.
- **La lista oculta lo viejo.** Solo salen las ofertas con fecha efectiva de **hasta 7 días** (hoy y los 7 anteriores), **más las marcadas «Aplicada»**, que se quedan hasta que las borres. Lo demás no se borra de la base de datos, solo deja de verse (y de contar). Para Claude (`ver_ofertas`), la lista trae solo las mismas visibles, para que no repita.
- **Tope de 500:** pasa a contar solo las ofertas visibles (las de 7 días y las aplicadas), para que lo viejo no bloquee guardar lo nuevo.
- **Filtros nuevos** (`LinkPills`, con contador) además de estado y fuente: **antigüedad** `?edad=` con «7 días» (por defecto), «3 días» y «Hoy», y **orden** `?orden=` con «Mejor encaje» (por defecto, como ahora) y «Más nuevas» (fecha efectiva descendente; a igualdad, la guardada más tarde, y luego el mejor encaje). Cada contador se calcula con los otros filtros aplicados, como ya hacen estado y fuente. Las «Aplicadas» más viejas solo salen con «7 días» (el valor por defecto): «Hoy» y «3 días» enseñan solo lo que de verdad es de hoy o de los últimos 3 días.
- **Etiqueta** en cada tarjeta y en la ficha: «Hoy», «Ayer» o «Hace N días», según la fecha efectiva.
- **Mensajes a Claude** (`job_search`, `job_mail`) piden solo ofertas de los últimos 7 días y que pongan siempre `publicada`; las descripciones de `guardar_ofertas` y `ver_ofertas` dicen lo mismo.

### 2.2 Correo para enviar el CV
- Cada oferta puede llevar **tres datos nuevos**: `para` (la dirección de correo de la empresa o del reclutador, opcional, hasta 200 letras con formato de correo), `asunto` (hasta 200) y `mensaje` (hasta 3 000: el texto del correo, con saludo, un par de párrafos cortos que digan por qué encajas y el cierre, y una línea que diga que va el CV adjunto). Se basan en tu CV y en la oferta, sin inventar nada.
- **Quién los rellena.** `guardar_ofertas` acepta `para`, `asunto` y `mensaje` en cada oferta; **con fuente `correo`, Claude debe ponerlos** (asunto y texto por cada empresa). Además, una herramienta nueva **`guardar_correo_oferta`** (`id`, `asunto`, `mensaje`, `para` opcional) lo guarda o lo sustituye en una oferta que ya existe, para cualquier fuente; avisa al móvil. Un `id` ajeno o inexistente devuelve «Oferta no encontrada».
- **En la ficha**, pestaña nueva **«Correo»** (entre Llamada y Oferta; ahora Encaje · Mi CV · Llamada · Correo · Oferta): «Para», «Asunto» y el mensaje en cajas con su botón de copiar cada uno («Copiar asunto», «Copiar mensaje», «Copiar dirección»), y una nota: «Adjunta tu CV en PDF: pídele a Claude en el chat que lo cree (pestaña Mi CV)». Sin correo, una línea que explica qué es y el botón «Pedir correo» (`job_email`, «Pedir a Claude» con el id de la oferta). En la lista, un chip «Correo listo» si la oferta lo tiene.
- La app **no envía el correo**: copias y pegas tú.

### 2.3 CV adaptado: solo texto en la app
- **`guardar_cv_adaptado`** cambia: ya no recibe el CV estructurado ni monta un PDF. Entrada: `id`, `cv` (el CV adaptado **en texto Markdown**, de 1 a 20 000 letras: secciones con `##`, viñetas con `-`; solo datos del CV real) y `carta` opcional (hasta 3 000). Guarda `cv_text`, la fecha y la carta (si no llega, conserva la que hay), sustituye el anterior y avisa al móvil. **No crea ningún archivo en Storage.**
- **El PDF lo crea Claude en el chat.** El mensaje `job_adapt` le pide: (1) leer `ver_curriculum` y la oferta (`ver_ofertas` con el id), mirar el diseño del CV original con `ver_pagina_curriculum`; (2) guardar el CV adaptado con `guardar_cv_adaptado`; (3) **crear en el chat un PDF** con el mismo diseño que el original y ese contenido, para que lo descargues de la conversación, sin guardarlo en root. Si su cuenta no tiene creación de archivos, que te lo diga y te dé el texto. (Que lo cree depende de Claude y de que tengas activada la creación de archivos en claude.ai; la app no lo comprueba.)
- **En la ficha, pestaña «Mi CV»:** botón «Adaptar mi CV a esta oferta» (como ahora), el **texto del CV adaptado** (Markdown) con «Copiar texto», la carta con «Copiar texto» y la fecha, y una nota: «El PDF te lo crea Claude en el chat: descárgalo de la conversación». **Desaparece** el enlace «Abrir PDF». La marca «tiene CV adaptado» sigue (ahora por el texto).
- **Se quita de la app:** `renderCvPdf` (`cv-pdf.ts`), el esquema `CvInput`, las dependencias `pdf-lib` y `@pdf-lib/fontkit`, y todo lo que sube, firma o borra archivos en `{user_id}/ofertas/`. `deleteOffer` solo borra la fila.
- **Los PDF que ya estén guardados** (de la spec 016) dejan de leerse y de verse. Para liberar el Storage hay que borrar a mano las carpetas `ofertas` del bucket `files` en el panel de Supabase (instrucción en `ESTADO.md`); `cv_path` queda sin uso y se elimina en una limpieza posterior (backlog).

## 3. Criterios de aceptación

| Id | Dado | Cuando | Entonces | Nivel de test |
|----|------|--------|----------|---------------|
| CA-1 | `JobOfferInput` (puro) | se validan ofertas con `publicada` de hoy, de hace 7 días, de hace 8 días, de mañana, ausente, y con fuente `telefono` sin `publicada` | acepta hoy y hace 7 días; rechaza hace 8 días («…más de 7 días…»), mañana y la ausencia en fuentes que no son `telefono`; `telefono` sin fecha es válida | unit |
| CA-2 | `JobOfferInput` (puro) | se validan `para`, `asunto` y `mensaje` | acepta `para` con formato de correo y lo deja vacío; rechaza `para` sin `@`, de 201 letras, asunto de 201 y mensaje de 3 001; acepta los límites exactos (200, 3 000) | unit |
| CA-3 | `offerDay`, `isInWindow`, `ageLabel` (puros) | se llaman con `posted_on` de hoy, de hace 3 días, de hace 7 y de hace 8, con y sin `posted_on` (usa el día de `created_at`), y con una «aplicada» de hace 20 días | la fecha efectiva es `posted_on` o el día de guardado; hoy, 3 y 7 días están dentro; 8 días, fuera; la aplicada vieja es visible; etiquetas «Hoy», «Ayer» y «Hace 3 días» | unit |
| CA-4 | `sortOffers(orden)` y el filtro de edad (puros) | se ordenan ofertas con distintas fechas y encajes por `nuevas` y por `encaje`, y se filtra por `hoy`, `3` y `7` | `nuevas`: fecha efectiva descendente, luego guardada más tarde, luego encaje; `encaje`: como antes (sin valorar al final); `hoy` deja solo las de hoy y `3` las de 3 días o menos | unit |
| CA-5 | `AdaptedCvInput` (puro) | se valida | exige `id` uuid y `cv` de 1 a 20 000 letras (rechaza vacío y 20 001); `carta` hasta 3 000 | unit |
| CA-6 | `ASK_FIELDS` y `buildPrompt` de `job_search`, `job_mail`, `job_adapt` y el nuevo `job_email` | se montan | `job_search` y `job_mail` piden solo ofertas «de los últimos 7 días» y `publicada`; `job_mail` pide por cada empresa un asunto y un mensaje para enviar el CV y la dirección (con `guardar_ofertas`, fuente correo); `job_adapt` pide `guardar_cv_adaptado` con el CV en texto y después **crear el PDF en el chat** con el diseño del CV original (`ver_pagina_curriculum`) sin guardarlo en root; `job_email` lleva el id de la oferta y pide `guardar_correo_oferta`; todos con `NO_INVENT`; ninguno entra en `SAVED_KINDS` | unit |
| CA-7 | los esquemas MCP | se miran | `guardar_correo_oferta` existe; `guardar_cv_adaptado` pide `cv` como texto (ya no un objeto) y su descripción dice que no se guarda ningún PDF; las descripciones de `guardar_ofertas` y `ver_ofertas` mencionan los 7 días; la lista de herramientas citadas por los mensajes de «Pedir a Claude» (`schemas.test.ts`) se actualiza con `guardar_correo_oferta` | unit |
| CA-8 | un usuario | `guardar_ofertas` con una oferta de hace 8 días y otra de hoy; con una de teléfono sin fecha | la primera da `{ error }` con su posición y no se guarda ninguna del lote; la de teléfono se guarda; con solo ofertas válidas (hoy y hace 7 días) se guardan | integ |
| CA-9 | un usuario | `guardar_ofertas` con una oferta de fuente `correo` con `para`, `asunto` y `mensaje`; luego `ver_ofertas` | la fila guarda los tres; `ver_ofertas` sin `id` trae `tiene_correo: true` y con `id` trae `para`, `asunto` y `mensaje`; las ofertas sin correo traen `tiene_correo: false` | integ |
| CA-10 | un usuario con una oferta | `guardar_correo_oferta` dos veces con textos distintos; con id ajeno; con mensaje de 3 001 | el segundo sustituye al primero y avisa al móvil (un aviso por llamada); el ajeno da «Oferta no encontrada» sin tocar nada; el largo da `{ error }` | integ |
| CA-11 | un usuario con una oferta | `guardar_cv_adaptado` con un texto y carta, y luego con otro texto sin carta; con 20 001 letras; con id ajeno | guarda `cv_text` y la fecha; el segundo sustituye el texto y **conserva** la carta; el largo da `{ error }`; el ajeno, «Oferta no encontrada»; **ninguna llamada crea archivos** en `<userId>/ofertas/` del Storage; avisa al móvil | integ |
| CA-12 | un usuario con ofertas de hoy, de hace 7 días, de hace 10 días y una «aplicada» de hace 20 | `getOffersScreen` y `ver_ofertas` sin filtros | la lista trae las de hoy, de hace 7 y la aplicada; no trae la de hace 10; los contadores de estado y fuente cuentan solo las visibles | integ |
| CA-13 | las mismas ofertas | `getOffersScreen` con `edad` `hoy` y `3`, y con `orden` `nuevas` | `hoy` deja solo las de hoy y `3` las de hasta 3 días (la aplicada vieja **no** sale en ellos: solo sale con `7`, el valor por defecto); `orden=nuevas` ordena por fecha efectiva descendente; el contador de cada pastilla respeta los otros filtros | integ |
| CA-14 | un usuario con 500 ofertas visibles y 30 antiguas | `guardar_ofertas` con una nueva; y con 499 visibles | con 500 visibles da `{ error }`; con 499 visibles (y las 30 antiguas) se guarda | integ |
| CA-15 | una oferta ya con `cv_path` de la spec 016 (sembrada) | `getOffer` y `deleteOffer` | `getOffer` ya no devuelve ninguna URL de PDF (ni la intenta firmar); `deleteOffer` borra la fila sin tocar Storage | integ |
| CA-16 | un usuario en el móvil con ofertas sembradas de hoy, hace 3, hace 7 y hace 10 días y una aplicada de hace 20 | abre «Ofertas», prueba las pastillas «Hoy», «3 días» y «7 días» y el orden «Más nuevas» | por defecto salen las de 7 días y la aplicada, y no la de hace 10; «Hoy» y «3 días» filtran con su contador; «Más nuevas» pone la de hoy arriba aunque tenga peor encaje; cada tarjeta lleva «Hoy», «Hace 3 días»… | e2e |
| CA-17 | una oferta con correo sembrada (`para`, asunto y mensaje) y otra sin él | abre la ficha de la primera y la pestaña «Correo»; y la de la segunda | enseña «Para», «Asunto» y el mensaje con «Copiar dirección», «Copiar asunto» y «Copiar mensaje» y la nota de adjuntar el PDF; la segunda enseña la explicación y «Pedir correo»; la lista marca «Correo listo» solo en la primera | e2e |
| CA-18 | una oferta con CV adaptado en texto y carta sembrados | abre «Mi CV» | enseña el texto del CV, «Copiar texto», la carta y la nota de que el PDF lo crea Claude en el chat; **no** hay enlace «Abrir PDF»; sin CV adaptado enseña «Adaptar mi CV a esta oferta» | e2e |

## 4. Fuera de alcance
- **Mandar un archivo desde la app al chat de Claude** (no existe) ni comprobar que Claude pueda crear archivos.
- **Enviar el correo** desde la app o por Gmail, y adjuntar el CV: copias y pegas tú.
- **Borrar automáticamente** las ofertas de más de 7 días (solo dejan de verse) y **borrar los PDF antiguos desde el código** (se hace a mano en el panel de Supabase).
- Quitar la columna `cv_path` (se deja sin uso; se limpia en otra spec).
- Volver a guardar CV adaptados como archivo, o conservar la plantilla de PDF de la app.
- Cambiar «Encaje», «Llamada» o los filtros de estado y fuente.
- Un cron que busque ofertas cada día.
- **Enviar el CV a empresas cercanas a Villafranca de Córdoba, de más cerca a más lejos y de 10 en 10:** el usuario lo pidió el 2026-12-14 y se separa en la **spec 018** (backlog #21), pendiente de decidir de dónde sale la lista de empresas.

## 5. Cómo se implementaría
- **Enfoque:** cambios sobre lo de la spec 016. Una migración **aditiva** (columnas nuevas), pura lógica de fechas y orden, una herramienta MCP nueva y otra cambiada, una pestaña más en la ficha y se elimina el generador de PDF.
- **Backend** (`src/features/empleo/`):
  - `input.ts`: `JobOfferInput` gana `para`, `asunto`, `mensaje` y exige `publicada` dentro de los últimos 7 días (menos en `telefono`); se quita `CvInput`; nuevos `AdaptedCvInput` y `OfferEmailInput`.
  - `logic.ts`: `offerDay`, `isInWindow`, `ageLabel`, `filterByAge` y `sortOffers(orden)`.
  - `offers.ts`: `saveOffers` guarda los campos nuevos y cuenta el tope sobre las visibles; `saveAdaptedCv` guarda texto (sin Storage); nueva `saveOfferEmail`; `getOffersScreen(estado, fuente, edad, orden)` aplica ventana, edad y orden y cuenta con los filtros cruzados; `listOffersForClaude` solo trae las visibles y `tiene_correo`; `getOffer` ya no firma ningún PDF.
  - `actions.ts`: `deleteOffer` sin Storage. Se borra `cv-pdf.ts` y su test.
  - `features/mcp/tools.ts`: `guardar_correo_oferta` (nueva), `guardar_cv_adaptado` (texto) y las descripciones de `guardar_ofertas`, `ver_ofertas` y `guardar_cv_adaptado`.
  - `features/estudios/ask.ts`: kind `job_email`, y los mensajes de `job_search`, `job_mail` y `job_adapt`.
  - `package.json`: fuera `pdf-lib` y `@pdf-lib/fontkit`.
- **Frontend:** `ofertas/page.tsx` (pastillas `?edad=` y `?orden=`, etiqueta de antigüedad y «Correo listo»), `oferta/[id]/page.tsx` (pestaña «Correo»), y los paneles de «Mi CV» y de correo en `features/empleo/components/`.
- **Docs:** `CLAUDE.md` (sección Ofertas), `docs/decisiones.md` (D-042), `docs/backlog.md` (#20) y `ESTADO.md` (con el paso manual de borrar las carpetas `ofertas`).
- **Reparto orientativo (≈4 tareas, ≤2 implementadores):** T1 migración, tipos, `input.ts` y `logic.ts`; T2 `offers.ts`, acciones, MCP, `ask.ts` y quitar el PDF y sus dependencias; T3 pantallas (lista y ficha); T4 docs.
- **Alternativas descartadas:**
  - *Generar el PDF al pulsar «Descargar»:* no guarda el archivo, pero deja el generador y su dependencia, y el usuario quiere el PDF en el chat con el diseño de su CV original.
  - *Borrar de verdad las ofertas viejas con un cron:* pierde datos sin avisar; ocultar basta.
  - *Dejar la lista como está y solo limitar a Claude:* las ofertas viejas seguirían apareciendo y el filtro de antigüedad no tendría sentido.

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `supabase/migrations/20261215000000_ofertas_ajustes.sql`, **aditiva**:
  ```sql
  alter table public.job_offers
    add column email_to      text check (email_to is null or char_length(email_to) <= 200),
    add column email_subject text check (email_subject is null or char_length(email_subject) <= 200),
    add column email_body    text check (email_body is null or char_length(email_body) <= 3000),
    add column email_at      timestamptz,
    add column cv_text       text check (cv_text is null or char_length(cv_text) <= 20000);
  ```
  - Compatible con el código actual (solo añade columnas). `cv_path` y su `check` se quedan sin uso. Bajada: `alter table … drop column` de las cinco.
  - No hay enum ni tabla nueva (no cambian `tests/support/tables.ts` ni `PAIRS`).
- **API (MCP):** nueva `guardar_correo_oferta`; cambian `guardar_cv_adaptado` (entrada: `cv` en texto en lugar de un objeto), `guardar_ofertas` (`publicada` obligatoria, y `para`, `asunto`, `mensaje` opcionales) y `ver_ofertas` (solo visibles, `tiene_correo`).
- **Dependencias:** se quitan `pdf-lib` y `@pdf-lib/fontkit`.
- **Orden de despliegue** (el usuario aplica la migración a mano): aplicar la migración en Supabase → subir a `main` → reconectar el conector en claude.ai → borrar las carpetas `ofertas` del bucket `files` en el panel de Supabase para liberar el Storage. Si el código llegara antes que la migración, la lectura de las nuevas columnas fallaría.

## 7. Choques con la app actual
- **Spec 016:** esta spec cambia contratos que sus tests ya fijan (`guardar_cv_adaptado` con CV estructurado y PDF, `Abrir PDF`, `CvInput`, `renderCvPdf`, `cv_path` firmado). El tester tiene que **adaptar y retirar** esos tests (`src/features/empleo/cv-pdf.test.ts`, `input.test.ts`, el bloque de `guardar_cv_adaptado` de `tests/integ/empleo.test.ts`, el e2e de «Mi CV» y de la ficha, y `tests/unit/schemas.test.ts`). Se registra como D-042.
- **Frase de la spec 016:** «el PDF lo monta la app con una plantilla propia» (D-041) queda **sustituida**: ahora lo crea Claude en el chat.
- **`SAVED_KINDS` / `claude_requests`:** no se tocan (`job_email` no se guarda).
- **Ofertas ya guardadas** sin `publicada`: usan el día en que se guardaron; las de más de 7 días dejan de verse (salvo aplicadas).
- **Carga instantánea:** igual que la 016 (`screenCache()`).

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Claude no puede crear el PDF en el chat (función de crear archivos apagada o no disponible) | Media | Medio | El mensaje le pide avisar y dar el texto; el CV adaptado queda en texto en la app para copiarlo |
| El PDF del chat no respeta el diseño del CV original | Media | Bajo | Se le pide mirar el original (`ver_pagina_curriculum`); si no gusta, se le pide rehacerlo en el chat |
| Una oferta no trae la fecha de publicación visible (portales que ponen «hace 3 semanas») | Media | Medio | `publicada` es obligatoria: Claude calcula la fecha o descarta la oferta; el mensaje lo dice |
| Se pierde de vista una oferta interesante por ocultarse a los 7 días | Media | Bajo | Se marca «Aplicada» y se queda; lo ocultado sigue en la base de datos |
| Los correos redactados suenan genéricos o inventan méritos | Media | Medio | Se basan en `ver_curriculum` y la oferta, con `NO_INVENT`; se copian y se retocan antes de enviar |
| PDF antiguos siguen gastando Storage hasta que se borren a mano | Alta | Bajo | Paso manual en `ESTADO.md`; son pocos |
| Integración y e2e no se ejecutan (sin Docker, D-020) | Media | Medio | Se escriben siguiendo los tests vecinos; unit y `tsc` corren en CI |

## 9. Requiere diseño
**No.** Pastillas, una pestaña más y paneles de texto con las primitivas de siempre.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 8/10 | Evita ofertas caducadas, deja el correo listo y quita lo que gasta Storage |
| Impacto en el objetivo del proyecto | 6/10 | Mejora lo recién hecho con lo que el usuario ha visto al usarlo |
| Urgencia / desbloquea otras | 6/10 | Busca trabajo ahora |
| **Importancia** (media) | **6,7/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **5/10** | Cambios en lógica, MCP, ask y dos pantallas; ~4 tareas |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **6,1** | |

## 11. Decisiones pendientes
Ya decidido por el usuario (2026-12-14): las ofertas son **solo de los últimos 7 días**, con filtros para ver las más nuevas; del correo se guarda **por cada empresa un asunto y el texto para mandar el CV**; el **PDF no se guarda en la app**: en la app solo queda el CV adaptado **en texto**, y **Claude crea el nuevo PDF en el chat** (con tu CV original y su diseño) para que lo descargues de ahí.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión |
|---|----------|----------|---------------------------|----------|
| DP-1 | ¿Qué pasa con una oferta guardada que pasa de 7 días? | (a) se oculta de la lista (salvo «Aplicada») y no se borra; (b) se queda visible; (c) se borra sola | (a): cumple «solo 7 días» sin perder datos ni borrar sin avisar (media) | (a) · Decidida por el planificador. El usuario no contestó; revisable |
| DP-2 | ¿Qué fecha cuenta? | (a) la de publicación (`posted_on`, obligatoria al guardar) o, sin ella, el día de guardado; (b) solo el día de guardado | (a): es lo que significa «de los últimos 7 días» (alta) | (a) · Decidida por el planificador |
| DP-3 | ¿El correo (asunto, texto, dirección) sirve para todas las fuentes? | (a) sí, obligatorio para `correo` y opcional en el resto; (b) solo `correo` | (a): también sirve para una oferta de portal con correo de contacto (media) | (a) · Decidida por el planificador |
| DP-4 | ¿La herramienta del correo es aparte? | (a) sí, `guardar_correo_oferta` además de los campos en `guardar_ofertas`; (b) solo en `guardar_ofertas` | (a): permite pedir el correo después, sin repetir la oferta (alta) | (a) · Decidida por el planificador |
| DP-5 | ¿Cuántos días por defecto en la lista y qué orden? | (a) 7 días y «Mejor encaje»; (b) 7 días y «Más nuevas» | (a): conserva el comportamiento de la 016; «Más nuevas» a un toque (media) | (a) · Decidida por el planificador |
| DP-6 | ¿Cómo se liberan los PDF ya guardados? | (a) a mano en el panel de Supabase; (b) una acción de limpieza en la app | (a): son pocos y es una vez (media) | (a) · Decidida por el planificador |
| DP-7 | ¿Se elimina ya la columna `cv_path`? | (a) no, queda sin uso y se limpia luego; (b) sí, en esta migración | (a): una migración aditiva no rompe el código viejo durante el despliegue (media) | (a) · Decidida por el planificador |
| DP-8 | ¿El tope de 500 cuenta lo oculto? | (a) no, solo lo visible; (b) todo | (a): lo viejo no debe bloquear guardar lo nuevo (alta) | (a) · Decidida por el planificador |
