# Spec 016 — Empleo: radar de ofertas, encaje y CV adaptado

> Estado: aprobada (2026-12-13) · Fecha: 2026-12-13 · Backlog: #19 · Rama: `feat/016-empleo-ofertas`

## 1. Resumen
La sección **Currículum** pasa a llamarse **Empleo** y tiene dos pestañas: **Currículum** (lo de hoy, sin cambios) y **Ofertas**, un radar de ofertas de trabajo donde vive todo junto: las que Claude encuentra **en los portales** (LinkedIn, InfoJobs, Indeed…), las que encuentra **en tu correo** (Gmail), y las que trabajas **por teléfono** (Claude te escribe el guion de la llamada). Cada oferta guarda su enlace, un **porcentaje de encaje** con tu CV, lo que **te falta o no cuadra**, un **CV adaptado en PDF** a esa oferta y, si hace falta, el guion de la llamada. Es para el dueño y su pareja, cada uno con sus datos. Ahora, porque el usuario busca trabajo y quiere tenerlo todo en root en vez de repartido entre portales, correo y notas.

## 2. Idea detallada

### 2.1 Cómo se «busca» (decisión del usuario, 2026-12-13)
La app **no rastrea portales ni lee el correo por su cuenta**: LinkedIn e InfoJobs lo prohíben en sus condiciones y bloquean los servidores, y la app no tiene IA propia (D-022). Se hace como en el resto de root: cada botón es un **«Pedir a Claude»** que monta la petición, la copia y abre Claude; Claude busca (en la web o en tu Gmail, con los conectores de tu cuenta de claude.ai) y **guarda las ofertas en root por MCP**. Las ofertas aparecen en la app cuando Claude las guarda. Nada se envía solo.

### 2.2 Navegación
- El menú de Brote cambia «Currículum» por **«Empleo»** (`/empleo`, pista «Tu CV y las ofertas»), mismo icono.
- Dos pestañas (`TopNav`): **Currículum** (`/empleo/curriculum`: exactamente la pantalla de la spec 013, sin cambios de contenido) y **Ofertas** (`/empleo/ofertas`). `/empleo` lleva a Currículum.
- La ruta vieja `/curriculum` **redirige** a `/empleo/curriculum` (enlaces, avisos push ya enviados y marcadores siguen funcionando). Los avisos nuevos de `guardar_consejo_curriculum` apuntan a la ruta nueva.

### 2.3 Pestaña «Ofertas»
- **Arriba, tarjeta «Buscar ofertas»** con tres botones, cada uno un «Pedir a Claude» con su formulario:
  - **Buscar en portales** (`job_search`): puesto (texto), ubicación o remoto (texto), portales (un selector: Todos, LinkedIn, InfoJobs, Indeed u otros), cuántas (3, 5, 10) y «algo más» (texto libre).
  - **Buscar en el correo** (`job_mail`): desde cuándo mirar (7 días, 30 días, 90 días) y «algo más». Pide a Claude que mire el correo en busca de ofertas, alertas de portales y mensajes de reclutadores.
  - **Guion de llamada** (`job_call`): empresa, puesto, a quién llamas (reclutador, empresa en frío, seguimiento tras enviar el CV) y «algo más». Claude crea una oferta de fuente «Teléfono» con su guion (2.6).
  - Si no hay CV subido, sale una línea «Sube tu CV en la pestaña Currículum para que Claude pueda valorar el encaje y adaptarlo» (los botones siguen funcionando).
- **Más abajo, «Añadir una oferta»** (hoja con formulario): título, empresa, fuente, enlace (opcional) y el texto de la oferta pegado (opcional). Para las que te llegan por otro lado y quieres valorar o adaptar.
- **Filtros** (`LinkPills`, con contador): por **estado** (Todas · Nuevas · Aplicadas · Descartadas; por defecto **Todas**) con `?estado=`, y por **fuente** con `?fuente=`.
- **Lista de tarjetas** (`Row` con enlace a la ficha), ordenadas por **encaje descendente** (las sin valorar, al final) y, a igualdad, por fecha de guardado (la más reciente arriba). Cada una: título, empresa, ubicación, chip de la fuente, chip de estado si no es «Nueva», y a la derecha el **encaje** en % con su tono (verde ≥ 75, ámbar 50–74, rojo < 50) o «Sin valorar». Si la valoración tiene algo que **bloquea**, un chip «Te falta algo clave». Si la valoración es de un CV anterior, el % sale con una marca «CV anterior».
- **Sin ofertas:** `EmptyState` «Aún no hay ofertas. Pídele a Claude que busque en los portales o en tu correo, o añade una a mano.»

### 2.4 Ficha de una oferta (`/empleo/oferta/[id]`)
Cabecera con título, empresa, ubicación, salario, chip de la fuente, **enlace «Abrir oferta»** (nueva pestaña, solo si hay enlace http/https) y el estado, que cambia el usuario con tres botones (Nueva · Aplicada · Descartada). «Borrar oferta» con confirmación. Debajo, pestañas (`Tabs`):
- **Encaje.** El **porcentaje** en grande con su tono, el veredicto de Claude como chip («Aplica», «Aplica adaptando el CV» o «No merece la pena»), el resumen, y tres listas:
  - **Cuadra** (lo que sí encaja de tu CV con la oferta);
  - **Te falta**, cada punto con su gravedad («Bloquea», «Pesa», «Menor»);
  - **No cuadra**: condiciones que no encajan contigo (sueldo, ciudad, modalidad, nivel, idioma…).
  - El **consejo** (qué hacer: aprender algo, matizar el CV, descartar).
  - Una nota fija: «Estimación de Claude a partir de tu CV y de la oferta. No es la probabilidad real de que te llamen».
  - Si la valoración se hizo con un CV anterior al actual: aviso «Valorada con un CV anterior» y el botón **«Valorar de nuevo»**. Sin valorar: «Valorar encaje» (`job_rate`). Siempre se puede pedir de nuevo.
- **Mi CV.** Botón **«Adaptar mi CV a esta oferta»** (`job_adapt`, con un selector «Con carta de presentación corta» / «Sin carta»). Cuando Claude lo guarda: el **PDF** del CV adaptado (enlace «Abrir PDF», con la fecha) y, si hay, el texto de la carta con «Copiar texto». Un solo CV adaptado por oferta: pedirlo otra vez lo sustituye (y borra el PDF anterior).
- **Llamada.** El guion en Markdown (apertura de 15 segundos, qué preguntar, respuestas a las objeciones típicas, cierre y qué apuntar) y el botón «Pedir guion de llamada» (`job_call` con esta oferta). Sin guion, el botón y una línea de qué es.
- **Oferta.** El texto de la oferta tal como lo guardó Claude (Markdown), el contacto (si lo hay) y de dónde salió.

### 2.5 Claude (MCP): cinco herramientas nuevas
Ninguna borra ni cambia el estado de una oferta: eso lo hace el usuario en la app.
- **`ver_ofertas`** (solo lectura). Entrada: `id` opcional. **Sin `id`:** `{ hoy, cv_subido, ofertas }` con las 200 más recientes: `id`, `titulo`, `empresa`, `fuente`, `estado`, `url`, `encaje`, `valoracion_desactualizada`, `tiene_cv_adaptado` y `tiene_guion`. Es lo que Claude mira **antes de guardar** para no repetir. **Con `id`:** la oferta entera (descripción, contacto, valoración completa, guion y carta) para editarla o seguir con ella. Un id ajeno o inexistente devuelve `{ error: "Oferta no encontrada" }`.
- **`guardar_ofertas`.** Entrada: `ofertas`, de 1 a 30:

  | Campo | Regla |
  |---|---|
  | `titulo` | 1 a 160 letras |
  | `empresa` | 1 a 120 letras |
  | `fuente` | `linkedin`, `infojobs`, `indeed`, `otro` (otro portal), `correo` o `telefono` |
  | `url` | opcional, `http` o `https`, hasta 2 000 letras |
  | `ubicacion` | opcional, hasta 160 (ciudad y modalidad: «Madrid · híbrido») |
  | `salario` | opcional, hasta 120 |
  | `descripcion` | opcional, hasta 8 000: funciones, requisitos y condiciones **copiados o resumidos con fidelidad**. Sin ella no se puede valorar bien |
  | `contacto` | opcional, hasta 200: nombre de la persona y cómo localizarla |
  | `publicada` | opcional, `YYYY-MM-DD`, hoy o anterior |

  - **Valida todo antes de guardar:** si una oferta no es válida devuelve `{ error }` con su posición y **no guarda ninguna**.
  - **Sin repetir:** cada oferta tiene una clave (`offerKey`: la URL sin parámetros de rastreo ni `#`, o empresa + título + fuente sin tildes, mayúsculas ni espacios). Las que ya estaban se **omiten** (no se tocan) y vuelven en `omitidas`.
  - **Tope:** como mucho 500 ofertas por usuario; pasado el tope, `{ error }` pidiendo borrar o descartar algunas.
  - Devuelve `{ guardadas: [{ id, titulo, empresa }], omitidas: [{ titulo, empresa }], mensaje }` y, si guardó alguna, **avisa al móvil** («Claude ha dejado N ofertas nuevas», `/empleo/ofertas`).
  - **La descripción de la herramienta** le dice que: guarde solo lo que sea una oferta real y vigente, con su enlace; **del correo guarde únicamente los datos de la oferta** (puesto, empresa, condiciones, contacto profesional), nunca el correo entero ni datos privados; no invente nada; y que después **valore cada oferta** con `guardar_valoracion_oferta`.
- **`guardar_valoracion_oferta`.** Entrada:

  | Campo | Regla |
  |---|---|
  | `id` | uuid de la oferta |
  | `encaje` | entero de 0 a 100 |
  | `veredicto` | `aplicar`, `adaptar` o `descartar` |
  | `resumen` | 1 a 600 letras |
  | `cuadra` | hasta 10 frases de hasta 200 letras |
  | `falta` | hasta 10 `{ texto (hasta 200), gravedad: bloquea \| pesa \| menor }`: lo que a su CV le falta frente a la oferta |
  | `no_cuadra` | hasta 10 frases de hasta 200: condiciones que no encajan (sueldo, ciudad, modalidad, nivel, idioma…) |
  | `consejo` | opcional, hasta 600 |

  Sustituye la valoración anterior. Guarda también **con qué CV se hizo** (la fecha de subida del CV de ese momento), para avisar cuando el CV cambie. Si no hay CV, devuelve `{ error }` (`NO_RESUME`): no se valora sin CV. **No avisa al móvil** (se valoran muchas a la vez).
  - **La descripción** exige: leer antes `ver_curriculum` y `ver_ofertas` con el `id`; ser **honesto y exigente** (el % es una estimación de encaje, no de que te contraten; no inflarlo); poner en `falta` y `no_cuadra` **todo** lo que de verdad no cuadre, sin suavizarlo; y no inventar experiencia que no esté en el CV.
- **`guardar_cv_adaptado`.** Entrada: `id` de la oferta, `cv` (contenido estructurado) y `carta` opcional (hasta 3 000 letras). `cv`:

  | Campo | Regla |
  |---|---|
  | `nombre` | 1 a 120 |
  | `titular` | opcional, hasta 160 (la línea bajo el nombre) |
  | `contacto` | hasta 6 líneas de hasta 120 (correo, teléfono, ciudad, enlaces) |
  | `resumen` | opcional, hasta 800 |
  | `experiencia` | hasta 10 `{ puesto, empresa, periodo, puntos (hasta 8 de hasta 300) }` |
  | `proyectos` | hasta 8 `{ nombre, descripcion (hasta 400), tecnologias (hasta 12) }` |
  | `formacion` | hasta 8 `{ titulo, centro, periodo }` |
  | `habilidades` | hasta 8 `{ grupo, items (hasta 20) }` |
  | `idiomas` | hasta 6 líneas de hasta 60 |

  Debe traer al menos una de `experiencia`, `proyectos` o `formacion`. **La app monta el PDF** con una plantilla propia (2.7); Claude solo manda el contenido, ordenado y recortado para esa oferta. Sustituye el CV adaptado anterior de esa oferta. Avisa al móvil («CV adaptado a «T»», ficha de la oferta). La descripción exige usar **solo datos que estén en el CV real** (`ver_curriculum`), reordenar y resaltar lo relevante para la oferta **sin inventar** empleos, títulos, fechas, cifras ni tecnologías, y que si falta un dato se lo pregunte al usuario.
- **`guardar_guion_llamada`.** Entrada: `id` de la oferta y `guion` (Markdown, 1 a 12 000 letras). Sustituye el anterior. Avisa al móvil. Para una llamada en frío sin oferta, Claude crea antes la oferta con `fuente: telefono` (con `guardar_ofertas`) y guarda el guion en ella. Descripción: guion hablado y corto, con apertura de 15 s, preguntas, respuestas a objeciones, cierre y qué apuntar; sin inventar datos del usuario; basado en su CV y en la oferta.

### 2.6 Teléfono
Claude no puede leer el móvil (llamadas, SMS o WhatsApp). «Teléfono» significa **ayudarte a llamar**: la fuente «Teléfono» son las ofertas que trabajas llamando (un reclutador, una empresa en frío, un seguimiento). Lo que Claude aporta es el **guion de la llamada**, guardado en la oferta. No se registran llamadas ni se marcan números desde la app.

### 2.7 El PDF del CV adaptado
- Se genera **en el servidor** con una librería de PDF (nueva dependencia, DP-3), A4, **una columna** y texto real seleccionable (legible por los filtros automáticos de las empresas): nombre y titular, contacto, resumen, experiencia, proyectos, formación, habilidades e idiomas, con saltos de página limpios si no cabe en una. Fuente DejaVu Sans (la de `assets/fonts`), con tildes, eñes y «€».
- Se guarda en el bucket `files` en `{user_id}/ofertas/<uuid>.pdf`; se firma para abrirlo. Al borrar la oferta o al sustituirlo, se borra el archivo.
- **No es el diseño de tu CV original**: es una plantilla sencilla con el mismo contenido adaptado. Quien quiera conservar su diseño, copia lo adaptado a su plantilla. Una sola plantilla (fuera de alcance: elegir otras).

## 3. Criterios de aceptación

| Id | Dado | Cuando | Entonces | Nivel de test |
|----|------|--------|----------|---------------|
| CA-1 | `JobOfferInput` y `JobOffersInput` (puros) | se validan entradas | rechaza título vacío o de 161, empresa vacía o de 121, `fuente` fuera de las seis, `url` que no es `http(s)` (`javascript:`, `ftp:`, sin esquema) o de 2 001, descripción de 8 001, contacto de 201, `publicada` futura o que no es fecha real, lista vacía o de 31; acepta los límites exactos (160, 120, 8 000…) | unit |
| CA-2 | `offerKey` (puro) | se calcula con la misma URL con y sin `?utm_source=x&trk=y`, con `#anclas`, con barra final y mayúsculas en el dominio; y sin URL con «Desarrollador Web» y «  desarrollador  WEB » de «Acme» | las mismas URL dan la misma clave; las mismas sin URL dan la misma clave (sin tildes, mayúsculas ni espacios de más); una URL con otro id de oferta (`?currentJobId=2`) da otra | unit |
| CA-3 | `MatchInput` (puro) | se validan entradas | rechaza `encaje` 101, -1 y 7,5; `veredicto` fuera de los tres; más de 10 elementos en una lista, frase de 201, `resumen` vacío o de 601, `gravedad` desconocida, `consejo` de 601, `id` que no es uuid; acepta 0 y 100 | unit |
| CA-4 | `matchBand(score)` e `isMatchStale(ratedResumeAt, resumeUploadedAt)` (puros) | se llaman | 75 y 100 dan «alto»; 50 y 74, «medio»; 49 y 0, «bajo». Es «de un CV anterior» si el CV actual se subió después de valorar, o si ya no hay CV; no lo es si coinciden; `null` (valorada sin CV registrado) cuenta como anterior solo si ahora hay CV | unit |
| CA-5 | `CvInput` (puro) | se valida | exige nombre y al menos una de experiencia, proyectos o formación; rechaza 11 empleos, 9 puntos en un empleo, un punto de 301, 7 líneas de contacto, un resumen de 801; acepta los límites; y el total no pasa de 30 000 letras | unit |
| CA-6 | `renderCvPdf(cv)` (servidor, sin red) | se genera con un CV completo con «Ñandú», «€», tildes y «ó» | los bytes empiezan por `%PDF-`; el texto que extrae `unpdf` contiene el nombre, el puesto, un punto de la experiencia y «Ñandú»; un CV con 40 puntos da más de una página y no corta ninguna línea | unit |
| CA-7 | `ASK_FIELDS` y `buildPrompt` de `job_search`, `job_mail`, `job_call`, `job_rate`, `job_adapt` | se montan con valores | `job_search` incluye puesto, ubicación y portales elegidos y pide mirar `ver_ofertas` antes y `ver_curriculum`, guardar con `guardar_ofertas` y valorar con `guardar_valoracion_oferta`; `job_mail` incluye el plazo, pide guardar solo los datos de la oferta (nunca el correo entero) y menciona Gmail; `job_call` pide `guardar_guion_llamada` y, sin oferta, crearla con `fuente: telefono`; `job_rate` y `job_adapt` llevan el id de la oferta (y `job_adapt`, la carta si se marcó); todos incluyen `NO_INVENT`; ninguno entra en «Usados antes» (`SAVED_KINDS` no cambia) | unit |
| CA-8 | los esquemas MCP | se miran | existen las cinco herramientas en `MCP_TOOLS`; `ver_ofertas` acepta `id` opcional; sus descripciones mencionan lo exigido en 2.5 («valora cada oferta», «solo los datos de la oferta», «no inventes», `ver_curriculum`); la lista de herramientas citadas por los mensajes de «Pedir a Claude» (`schemas.test.ts`) se amplía con las nuevas que citan | unit |
| CA-9 | el menú | se lee `MENU` | hay una entrada «Empleo» que lleva a `/empleo` con la pista «Tu CV y las ofertas»; ya no hay ninguna que lleve a `/curriculum` | unit |
| CA-10 | un usuario sin ofertas | `guardar_ofertas` con 3 (de fuentes `linkedin`, `infojobs` y `correo`, una sin URL) | crea 3 filas con estado «nueva» y sin valoración; devuelve sus `id`; y crea **un solo** aviso de tipo `claude` con `url` `/empleo/ofertas` | integ |
| CA-11 | ya hay una oferta con URL | `guardar_ofertas` con la misma URL con `?utm_source=x`, y una nueva | la repetida vuelve en `omitidas` sin cambiar la fila existente; la nueva se guarda; con todas repetidas no crea aviso | integ |
| CA-12 | un usuario | `guardar_ofertas` con una oferta válida y otra con `url: "javascript:alert(1)"`; y otra con 31 ofertas | `{ error }` con la posición de la inválida; no se guarda ninguna de ellas | integ |
| CA-13 | un usuario con 500 ofertas | `guardar_ofertas` con una nueva | `{ error }` que pide borrar o descartar; no se guarda; con 499 sí se guarda una | integ |
| CA-14 | un usuario con CV subido y una oferta | `guardar_valoracion_oferta` con encaje 82, veredicto `adaptar`, dos `cuadra`, un `falta` bloqueante y un `no_cuadra`; luego otra con 40 | la primera guarda todo y `rated_resume_at` = fecha de subida del CV; la segunda **sustituye** (no acumula); no crea aviso; un id inexistente o de otro usuario devuelve «Oferta no encontrada» | integ |
| CA-15 | un usuario sin CV con una oferta | `guardar_valoracion_oferta` | `{ error }` con `NO_RESUME`; la oferta sigue sin valoración | integ |
| CA-16 | un usuario con una oferta | `guardar_cv_adaptado` con un CV válido y carta; luego otra vez con otro CV | la primera crea un PDF en `<userId>/ofertas/` (existe en Storage y empieza por `%PDF-`), guarda `cv_path`, la carta y la fecha, y avisa; la segunda cambia el archivo, el viejo ya no existe y la carta se conserva si no llega otra; un CV inválido o de otra oferta devuelve `{ error }` y no deja archivos | integ |
| CA-17 | un usuario con una oferta | `guardar_guion_llamada` dos veces con guiones distintos; con 12 001 letras | el segundo sustituye al primero y avisa; el largo da `{ error }` | integ |
| CA-18 | un usuario con 3 ofertas, una valorada y otra con CV adaptado | `ver_ofertas` sin `id` y con `id` | la lista trae los campos del contrato (incluidos `tiene_cv_adaptado`, `tiene_guion`, `valoracion_desactualizada` y `hoy`); con `id` trae descripción, valoración completa, guion y carta; sin ofertas, `ofertas: []` | integ |
| CA-19 | el usuario A con una oferta, su CV adaptado y su guion | B llama a `ver_ofertas` con ese id, a `guardar_valoracion_oferta`, `guardar_cv_adaptado`, `guardar_guion_llamada`, `setOfferStatus` y `deleteOffer` | todo devuelve «Oferta no encontrada» o no cambia nada; la lista de B no la incluye; la oferta de A y su PDF siguen igual; y B no puede firmar el PDF de A | integ |
| CA-20 | una oferta con CV adaptado | el usuario llama a `setOfferStatus` (aplicada, descartada, nueva) y a `deleteOffer` | cambia el estado y persiste; el borrado quita la fila y el PDF de Storage; una oferta añadida a mano con `addOffer` (título, empresa, fuente, enlace y texto) entra como «nueva» y respeta la clave (la repetida da `{ error: "Ya tienes esta oferta" }`) | integ |
| CA-21 | un usuario con CV y una oferta valorada | sube un CV nuevo (`saveResume`) | la oferta conserva su valoración y `isMatchStale` pasa a verdadero; borrar el CV también la deja como «de un CV anterior» | integ |
| CA-22 | un usuario con `guardar_consejo_curriculum` | guarda una recomendación | el aviso apunta a `/empleo/curriculum` (las pruebas de la spec 013 que miraban `/curriculum` se adaptan) | integ |
| CA-23 | un usuario en el móvil | abre el menú de Brote → «Empleo»; navega a `/curriculum` | llega a Empleo con las pestañas Currículum · Ofertas y se ve el CV de siempre; `/curriculum` redirige a `/empleo/curriculum` | e2e |
| CA-24 | un usuario sin ofertas | abre «Ofertas» | ve «Aún no hay ofertas…», la tarjeta «Buscar ofertas» con los tres botones, y sin CV, la línea de subir el CV; al pulsar «Buscar en portales» se abre su formulario con puesto, ubicación y portales | e2e |
| CA-25 | cuatro ofertas sembradas (82 %, 55 %, sin valorar, una descartada de 90 %) | abre «Ofertas», pulsa el filtro de estado «Descartadas» y el de fuente «InfoJobs» | el orden es 90 (descartada), 82, 55 y la sin valorar al final; cada una muestra su tono (verde, ámbar), la de «falta algo clave» lleva su chip y la de CV anterior su marca; los filtros reducen la lista y su contador coincide | e2e |
| CA-26 | una oferta valorada sembrada, con CV adaptado y guion | abre su ficha y recorre las pestañas | **Encaje** enseña el %, el veredicto, el resumen, las tres listas con las gravedades y la nota de estimación; **Mi CV** enseña el enlace «Abrir PDF» y la carta; **Llamada** enseña el guion; **Oferta** enseña la descripción; el enlace «Abrir oferta» lleva `target="_blank"` y `rel` con `noopener` | e2e |
| CA-27 | una oferta nueva | cambia el estado a «Aplicada», recarga; pulsa «Añadir una oferta» y rellena título, empresa y fuente; borra la primera | el estado persiste tras recargar; la añadida sale en la lista; el borrado pide confirmación y la quita | e2e |

## 4. Fuera de alcance
- **Rastrear los portales o leer el correo desde la app** (scraping, APIs de portales, OAuth de Gmail) y automatizar claude.ai: prohibido por sus condiciones. Todo va por «Pedir a Claude» + MCP.
- **Un radar automático periódico** (que busque cada día sin que lo pidas) y avisos de ofertas nuevas por portal. Hoy hay que pedirlo; se podría programar en claude.ai por tu cuenta.
- **Aplicar a ofertas, enviar correos o mensajes por ti**, o rellenar formularios de los portales.
- **Leer llamadas, SMS o WhatsApp**, grabar llamadas o marcar números. «Teléfono» es solo el guion.
- **Seguimiento de entrevistas** (fechas, etapas, notas), un pipeline más allá de Nueva · Aplicada · Descartada, y recordatorios de seguimiento.
- **Elegir entre plantillas de PDF**, conservar el diseño del CV original, o editar el CV adaptado en la app (se le pide a Claude que lo rehaga).
- **Varias versiones de CV adaptado por oferta** (solo la última).
- **Una probabilidad «real» de que te contraten**: el % es una estimación de encaje de Claude.
- Ofertas en **Hoy**, en el calendario global o en un objetivo.
- Guardar las peticiones en «Usados antes» (no entran en `SAVED_KINDS`).

## 5. Cómo se implementaría
- **Enfoque:** una tabla `job_offers` con RLS (la valoración, el CV adaptado y el guion van en la misma fila: son de una a una con la oferta), cinco herramientas MCP, dos pantallas nuevas (lista y ficha) bajo `/empleo`, y el generador de PDF.
- **Backend** (`src/features/empleo/`, nuevo; `curriculum` no se mueve):
  - `input.ts` (puro): `JobOfferInput`, `JobOffersInput`, `MatchInput`, `CvInput`, `offerKey`, `normalizeUrl`.
  - `logic.ts` (puro): `matchBand`, `isMatchStale`, `sortOffers`, `blockerCount`.
  - `cv-pdf.ts` (`server-only`): `renderCvPdf(cv)` con la librería de PDF y DejaVu Sans.
  - `offers.ts` (`server-only`): `saveOffers`, `saveMatch`, `saveAdaptedCv`, `saveCallScript`, `listOffersForClaude`, `getOffersScreen`, `getOffer` (con URLs firmadas por `signPaths`).
  - `actions.ts` (`"use server"`): `addOffer`, `setOfferStatus`, `deleteOffer` (con `removeRowFile`), por `mutate()`.
  - `features/estudios/ask.ts`: cinco kinds nuevos (`job_search`, `job_mail`, `job_call`, `job_rate`, `job_adapt`) con sus campos y mensajes; `AskContext` gana los datos de la oferta (id, título, empresa).
  - `features/mcp/tools.ts`: las cinco herramientas; `guardar_consejo_curriculum` apunta a la ruta nueva.
  - `lib/constants.ts`: `JOB_SOURCES`, `JOB_STATUS`, `JOB_VERDICTS`, `GAP_SEVERITY` (catálogos que coinciden con los enums de Postgres) y su entrada en `catalogos.test.ts`.
  - `lib/types.ts`: `JobOffer`.
- **Frontend:**
  - `app/(app)/empleo/(tabs)/layout.tsx` (pestañas), `curriculum/page.tsx` (el contenido de la pantalla actual, movido) y `ofertas/page.tsx`; `app/(app)/empleo/oferta/[id]/page.tsx`; `app/(app)/empleo/page.tsx` redirige; `app/(app)/curriculum/page.tsx` pasa a redirigir.
  - `features/empleo/components/`: tarjeta de oferta, `MatchPanel`, `AdaptedCvPanel`, `CallScriptPanel`, formulario de «Añadir oferta» y los filtros. Todo con las primitivas y tokens de la casa (`Row`, `Chip`, `Tabs`, `LinkPills`, `ActionButton`, `FormSheet`, `CopyButton`, `Markdown`, `EmptyState`), sin hex. Patrón de la casa: cabecera estática + `<Suspense>` + vista con `"use cache: private"` y `screenCache()`; `searchParams` y `params` se leen fuera.
  - `components/layout/nav-config.ts`: la entrada del menú pasa a «Empleo».
- **Docs:** `CLAUDE.md` (sección Currículum → Empleo: ofertas, MCP, PDF, migración), `docs/decisiones.md` (D-041), `docs/backlog.md` (#19) y `ESTADO.md` (orden de despliegue).
- **Reparto orientativo (≈7 tareas, ≤3 implementadores):** T1 migración, tipos, constantes, `input.ts`, `logic.ts`, fila mínima; T2 dependencia y `cv-pdf.ts`; T3 `offers.ts`, acciones y herramientas MCP; T4 mensajes de «Pedir a Claude»; T5 mover Currículum a `/empleo`, redirecciones y menú; T6 pantallas Ofertas y ficha; T7 docs.
- **Alternativas descartadas:**
  - *Rastrear portales o conectar la API de Gmail desde la app:* contra las condiciones de los portales y de Google, y obliga a guardar claves y tokens de tu correo. Con Claude por MCP la app nunca ve tu correo.
  - *Tablas separadas para valoración, CV y guion:* son 1 a 1 con la oferta y siempre se piden juntas.
  - *Una API de ofertas con clave propia (p. ej. Adzuna):* el usuario eligió solo Claude.
  - *Guardar las peticiones en «Usados antes»:* exigiría ampliar el `check` de `claude_requests` sin que lo haya pedido nadie.
  - *Que Claude devuelva el PDF ya hecho:* no puede crear archivos en la app; la app monta el PDF con su plantilla y Claude manda solo el contenido.

## 6. Cambios en datos y API
- **Base de datos:** migración nueva `supabase/migrations/20261214000000_ofertas_empleo.sql`. Boceto (los nombres definitivos los fija el plan):
  ```sql
  create type public.job_source  as enum ('linkedin','infojobs','indeed','otro','correo','telefono');
  create type public.job_status  as enum ('nueva','aplicada','descartada');
  create type public.job_verdict as enum ('aplicar','adaptar','descartar');

  create table public.job_offers (
    like private.owned including all,
    title        text not null check (char_length(title) between 1 and 160),
    company      text not null check (char_length(company) between 1 and 120),
    source       public.job_source not null,
    status       public.job_status not null default 'nueva',
    dedupe_key   text not null,
    url          text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
    location     text check (location is null or char_length(location) <= 160),
    salary       text check (salary is null or char_length(salary) <= 120),
    description  text check (description is null or char_length(description) <= 8000),
    contact      text check (contact is null or char_length(contact) <= 200),
    posted_on    date,
    -- valoración de Claude
    match_score  smallint check (match_score between 0 and 100),
    match_verdict public.job_verdict,
    match_summary text check (match_summary is null or char_length(match_summary) <= 600),
    match_fits   jsonb not null default '[]',
    match_gaps   jsonb not null default '[]',
    match_mismatch jsonb not null default '[]',
    match_advice text check (match_advice is null or char_length(match_advice) <= 600),
    rated_at     timestamptz,
    rated_resume_at timestamptz,
    -- CV adaptado
    cv_path      text unique check (cv_path is null or cv_path like user_id::text || '/ofertas/%'),
    cv_letter    text check (cv_letter is null or char_length(cv_letter) <= 3000),
    cv_at        timestamptz,
    -- guion de llamada
    call_script  text check (call_script is null or char_length(call_script) <= 12000),
    call_script_at timestamptz,
    unique (user_id, dedupe_key)
  );
  create index on public.job_offers (user_id, status, match_score desc nulls last);
  select private.setup_owned_table('public.job_offers');
  ```
  - Solo crea tipos y una tabla: compatible con el código actual. Bajada: `drop table public.job_offers` y los tres tipos (los PDF quedarían en Storage).
  - Fila mínima en `tests/support/tables.ts`: `job_offers: { title: "Oferta", company: "Acme", source: "linkedin", dedupe_key: "acme|oferta|linkedin" }`. Enums nuevos a `PAIRS` de `tests/integ/catalogos.test.ts`.
  - `rated_resume_at` es la fecha de subida del CV (`resumes.uploaded_at`) cuando Claude valoró.
- **Storage:** carpeta nueva `{user_id}/ofertas/` (PDF del CV adaptado). Se borran con `removePaths` / `removeRowFile`.
- **Dependencias:** una librería de PDF nueva (DP-3).
- **API (MCP):** nuevas `ver_ofertas`, `guardar_ofertas`, `guardar_valoracion_oferta`, `guardar_cv_adaptado` y `guardar_guion_llamada`. `guardar_consejo_curriculum` solo cambia la URL del aviso.
- **Orden de despliegue** (el usuario aplica la migración a mano): aplicar la migración en Supabase → subir a `main` → reconectar el conector en claude.ai. Si el código llegara antes, las pantallas de Ofertas fallarían al leer `job_offers`.

## 7. Choques con la app actual
- **Spec 013 (Currículum):** la pantalla se **mueve** a `/empleo/curriculum` y el menú cambia de nombre. Los tests que miran `/curriculum` (`nav-config.test.ts`, el aviso de `tests/integ/curriculum.test.ts` y los e2e que entren por esa ruta, si los hay) se adaptan; `/curriculum` se queda como redirección. Hace falta una decisión nueva (D-041).
- **`SAVED_KINDS` / `claude_requests`:** no se tocan (los kinds nuevos no se guardan), así que no hay migración sobre esa tabla.
- **`tests/unit/schemas.test.ts`:** la lista exacta de herramientas citadas por los mensajes de «Pedir a Claude» **sí cambia** (los mensajes nuevos citan herramientas nuevas): se amplía.
- **`AskContext`:** gana campos de la oferta; `buildPrompt` y `ASK_FIELDS` son `Record<AskKind, …>`, así que los cinco kinds nuevos obligan a completar ambos (lo comprueba `tsc`).
- **`figures.ts`:** no se toca. El PDF no usa `@napi-rs/canvas`.
- **Privacidad:** el CV y el correo llevan datos personales. La app no lee el correo: lo hace Claude, con tu conector, y solo se guarda lo que él mande a `guardar_ofertas`. `contacto` es el único dato de terceros y es profesional.
- **Carga instantánea:** la lista y la ficha usan `screenCache()`; `mutate()` ya las refresca. Claude guarda por MCP, que no refresca: la app lo ve al volver (`RefreshOnReturn`) o al abrir la pestaña.
- **Cron y avisos:** sin cambios. Los avisos de Claude (`claude`) ya tienen su interruptor en Ajustes.

## 8. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Claude no consigue ver las ofertas de LinkedIn o InfoJobs (las páginas bloquean a los robots o piden iniciar sesión) y trae pocas, o de buscadores | Alta | Alto | Se dice claro en la pantalla («Claude busca con la web pública: puede que no vea todo»); se guarda siempre el enlace para abrir la oferta; «Añadir una oferta» a mano; la búsqueda por correo (alertas de InfoJobs y LinkedIn) es la vía más fiable |
| El % de encaje se interpreta como probabilidad real de que te cojan | Alta | Medio | Se llama «Encaje», con la nota fija de «estimación»; la descripción obliga a Claude a ser exigente y a listar todo lo que no cuadra |
| Claude infla el % o se inventa experiencia en el CV adaptado | Media | Alto | `NO_INVENT` y reglas explícitas en las descripciones; la valoración y el PDF se revisan antes de enviar; el PDF solo lleva lo que Claude manda, que sale de `ver_curriculum` |
| El PDF generado se ve pobre o rompe la maquetación con textos largos | Media | Medio | Una plantilla simple, límites de longitud por campo, saltos de página probados en unit (CA-6); se puede pedir que Claude lo rehaga más corto |
| La librería de PDF no funciona en Vercel (empaquetado, fuentes) | Media | Alto | Se elige una librería pura de JS (DP-3) y la fuente se lee de `assets/fonts`, como las figuras; el unit comprueba el PDF y el build lo empaqueta |
| El correo se lee y se guarda de más (datos privados de terceros) | Baja | Alto | La descripción de `guardar_ofertas` y el mensaje de `job_mail` piden guardar solo los datos de la oferta; `contacto` está limitado a 200 letras; la app no ve el correo |
| La lista se llena de ofertas viejas o repetidas | Media | Bajo | Clave de repetidas, tope de 500, filtro por estado y «Descartada» con un toque |
| Se despliega el código antes que la migración | Baja | Alto | Orden de despliegue en la sección 6 y aviso en `ESTADO.md` |
| Mover Currículum a `/empleo` rompe enlaces o pruebas | Media | Bajo | `/curriculum` redirige; los tests afectados se adaptan (sección 7) |
| Integración y e2e no se ejecutan (sin Docker, D-020) | Media | Medio | Se escriben siguiendo los tests vecinos; unit y `tsc` corren en CI |

## 9. Requiere diseño
**No.** Pestaña y ficha con las primitivas de siempre (`TopNav`, `Tabs`, `Row`, `Chip`, `LinkPills`, `ProgressBar`, `FormSheet`, `EmptyState`). Lo único nuevo es la cabecera de la pestaña «Encaje» (el % en grande con su tono y las tres listas), que se resuelve con `Section` y `Chip`. Si prefieres verlo antes, se hace un prototipo aparte.

## 10. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 9/10 | Pedido por el usuario: buscar trabajo en un solo sitio, con encaje y CV adaptado |
| Impacto en el objetivo del proyecto | 7/10 | Cierra el bloque de carrera (CV, LinkedIn y ofertas) sobre lo que ya hay |
| Urgencia / desbloquea otras | 6/10 | El usuario busca trabajo ahora |
| **Importancia** (media) | **7,3/10** | |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **2/10** | Tabla, tres enums, cinco herramientas, generador de PDF con dependencia nueva, dos pantallas con pestañas, mover Currículum y cinco formularios de «Pedir a Claude»; ~7 tareas |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,5** | |

## 11. Decisiones pendientes
Ya decidido por el usuario (2026-12-13): la sección pasa a **Empleo** con pestañas **Currículum** y **Ofertas**; los botones de buscar son **«Pedir a Claude»** (portales y correo); «Teléfono» es un **guion de llamada**; el CV adaptado es un **PDF generado**; la ficha enseña el **enlace**, un **porcentaje** y lo que **te falta o no cuadra**.

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión |
|---|----------|----------|---------------------------|----------|
| DP-1 | ¿Ruta y nombre? | (a) `/empleo` con «Empleo»; (b) `/ofertas` | (a): cubre CV y ofertas, mismo icono (media) | (a) · Decidida por el planificador |
| DP-2 | ¿Cómo se llama el porcentaje? | (a) «Encaje», con nota de estimación; (b) «Probabilidad» | (a): no es una probabilidad real de que te contraten y no quiero que se lea así (alta) | (a) · Decidida por el planificador |
| DP-3 | ¿Qué librería de PDF? | (a) `pdf-lib` (JS puro) + `@pdf-lib/fontkit` para DejaVu; (b) `pdfkit`; (c) dibujar con `@napi-rs/canvas` | (a): sin archivos nativos ni de datos que Vercel no empaquete; texto real y tildes con DejaVu. Se confirma en T2 con el unit y el build (media) | (a) · Decidida por el planificador |
| DP-4 | ¿Valoración, CV y guion en la misma fila? | (a) sí, columnas de `job_offers`; (b) tablas aparte | (a): son 1 a 1 y se piden siempre juntos (alta) | (a) · Decidida por el planificador |
| DP-5 | ¿Quién cambia el estado de una oferta (aplicada, descartada)? | (a) solo el usuario, en la app; (b) también Claude | (a): Claude no sabe si aplicaste (alta) | (a) · Decidida por el planificador |
| DP-6 | ¿Avisa al móvil Claude al guardar? | (a) sí al guardar ofertas, el CV y el guion; no al valorar; (b) nunca | (a): el usuario no mira el chat mientras Claude trabaja; valorar se hace en lote y llenaría el móvil (media) | (a) · Decidida por el planificador |
| DP-7 | ¿Se guardan las peticiones usadas? | (a) no; (b) sí (ampliar `claude_requests`) | (a): evita una migración sobre otra tabla y los formularios son cortos (media) | (a) · Decidida por el planificador |
| DP-8 | ¿Tope de ofertas y de lote? | (a) 500 por usuario y 30 por llamada; (b) sin tope | (a): evita que una búsqueda descontrolada llene la base (media) | (a) · Decidida por el planificador |
| DP-9 | ¿Se puede valorar sin CV? | (a) no (`NO_RESUME`); (b) sí, a ciegas | (a): sin CV el % no significa nada (alta) | (a) · Decidida por el planificador |
| DP-10 | ¿Se puede añadir una oferta a mano? | (a) sí, formulario corto; (b) solo Claude | (a): hay ofertas que te llegan por otro lado y quieres valorar (alta) | (a) · Decidida por el planificador |
