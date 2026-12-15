# Plan 017 — Ofertas: solo 7 días, correo para enviar el CV y CV adaptado en texto

> Estado: aprobado (2026-12-14) · Spec: `spec.md` (aprobada) · Rama: `feat/017-ofertas-ajustes`

Decisiones que respeta:
- **DP-1 a DP-8 de la spec**, todas decididas (la DP-1 la fijó el planificador y es revisable). Este plan no las reabre. T4 las registra como **D-042** en `docs/decisiones.md` (las ofertas son solo de los últimos 7 días y se ocultan, no se borran; cada oferta puede llevar correo con dirección, asunto y mensaje; el CV adaptado es solo texto y el PDF lo crea Claude en el chat; se quita el generador de PDF y se sustituye lo dicho en D-041 sobre la plantilla propia).
- D-020 (CI: lint, tipos y unit), D-022 (solo Claude, sin IA propia), D-041 (spec 016).
- Multiusuario: RLS por `user_id`, sin cambios.

Ninguna tarea contradice una decisión registrada, salvo la frase de D-041 «el PDF lo monta la app con su plantilla propia», que D-042 sustituye.

**Requiere diseño: no** (§9 de la spec).

**Verificación ligera** (memoria del proyecto): cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit`; al final, `npm run build` (la ficha y la lista cambian). La integración y los e2e se escriben pero no se ejecutan sin Docker (*(Docker)*). Las pantallas se miran una vez a mano.

**Tests de la spec 016 que cambian** (el candado de la 016 ya se liberó, así que el tester los puede editar): se **retiran** `src/features/empleo/cv-pdf.test.ts` y los bloques de `CvInput` de `input.test.ts`; se **adaptan** el bloque de `guardar_cv_adaptado`, `getOffer` y `deleteOffer` de `tests/integ/empleo.test.ts`, los e2e de la ficha (CA-26 «Abrir PDF», pestañas y orden de la lista) en `tests/e2e/flujos/empleo.spec.ts`, el bloque de empleo de `tests/unit/schemas.test.ts` y los de `ask.test.ts` de `job_adapt`. Los e2e de la 016 que siembran ofertas sin `publicada` seguirán válidos (cuenta el día de guardado).

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Base: migración, tipo y lógica pura | `supabase/migrations/20261215000000_ofertas_ajustes.sql` (nuevo), `src/lib/types.ts` (`JobOffer`), `src/features/empleo/input.ts`, `src/features/empleo/logic.ts` | CA-1 a CA-5 | — | no | tsc, lint, `npm run test:unit -- src/features/empleo`; *(Docker)* `db:reset` + `test:integ -- tests/integ/rls.test.ts` |
| T2 | Servidor, MCP y «Pedir a Claude»; se quita el PDF | `src/features/empleo/offers.ts`, `actions.ts`, `cv-pdf.ts` (**se borra**), `src/features/mcp/tools.ts` (**solo** las herramientas de ofertas), `src/features/estudios/ask.ts` (**solo** los kinds `job_*`), `package.json` y `package-lock.json` (fuera `pdf-lib` y `@pdf-lib/fontkit`), `next.config.ts` (solo si algo del PDF lo necesita) | CA-6 a CA-15 | T1 | no | todo el unit en verde; *(Docker)* `test:integ -- tests/integ/empleo.test.ts tests/integ/mcp.test.ts` |
| T3 | Pantallas: lista y ficha | `src/app/(app)/empleo/(tabs)/ofertas/page.tsx`, `src/app/(app)/empleo/oferta/[id]/page.tsx`, `src/features/empleo/components/` | CA-16 a CA-18 | T2 | no | tsc, lint, unit, **`npm run build`**, y a mano en el navegador |
| T4 | Docs: `CLAUDE.md`, `docs/decisiones.md` (D-042), `docs/backlog.md` (#20), `ESTADO.md` (con el orden de despliegue y el paso manual de borrar las carpetas `ofertas`) | esos cuatro | — | T3 | no | leerlo; lint |

### Detalle de cada tarea
**T1.**
- Migración con el SQL de §6 de la spec (cinco columnas nuevas, sin tocar `cv_path`). `JobOffer` en `types.ts` gana `email_to`, `email_subject`, `email_body`, `email_at` y `cv_text`.
- `input.ts`:
  - `JobOfferInput` gana `para` (correo válido, hasta 200; cadena vacía = ausente), `asunto` (hasta 200) y `mensaje` (hasta 3 000), y `publicada` pasa a **obligatoria** salvo con `fuente: telefono`, con una ventana de hace 7 días a hoy (hora de Madrid, con los helpers de `lib/dates.ts`) y el mensaje «La oferta es de hace más de 7 días: solo se guardan las de los últimos 7». Constante `OFFER_WINDOW_DAYS = 7`.
  - Se quita `CvInput` (y `MAX_CV_LETTERS`). Nuevos: `AdaptedCvInput` (`id` uuid, `cv` 1 a 20 000 con `trim`, `carta` opcional hasta 3 000) y `OfferEmailInput` (`id`, `asunto`, `mensaje`, `para` opcional).
- `logic.ts` (puro): `offerDay(offer)` (`posted_on` o el día de `created_at` en Madrid), `isInWindow(day, today)`, `isVisible(offer, today)` (ventana o `status === "aplicada"`), `ageLabel(day, today)` («Hoy», «Ayer», «Hace N días»), `filterByAge(offers, edad, today)` (`hoy`, `3`, `7`; con `hoy` y `3` las aplicadas viejas no entran) y `sortOffers(offers, orden)` con `orden` `"encaje"` (el de ahora) o `"nuevas"` (fecha efectiva descendente, luego `created_at` descendente, luego encaje). La firma exacta la fija el tester en sus tests (nombres de la spec); el implementador la respeta.

**T2.**
- `offers.ts`:
  - `insertOffers`: guarda `email_to`, `email_subject`, `email_body` (y `email_at` si hay asunto o mensaje) y `posted_on`; el tope de 500 cuenta solo las ofertas **visibles** (lee `posted_on`, `created_at` y `status` y usa `isVisible`). Las de `telefono` sin fecha dejan `posted_on` a `null`.
  - `saveAdaptedCv(id, cv, carta?)`: valida con `AdaptedCvInput`, lee la oferta (RLS; si no existe, «Oferta no encontrada») y actualiza `cv_text`, `cv_at` y, si llega, `cv_letter`. **Sin Storage, sin `renderCvPdf`.**
  - Nueva `saveOfferEmail(input)`: valida con `OfferEmailInput`, lee la oferta y actualiza `email_*` (sustituye; `para` solo si llega).
  - `getOffersScreen(estado?, fuente?, edad?, orden?)`: lee las ofertas, aplica `isVisible` y después los filtros; los contadores de cada grupo de pastillas (estado, fuente, edad) se calculan con los **otros** filtros aplicados; valores inválidos se ignoran; cada oferta lleva `day` (fecha efectiva) y `ageLabel` y `hasEmail`. La lista sigue sin `description`, `call_script`, `cv_text` ni `email_body`.
  - `listOffersForClaude`: solo las visibles (por `isVisible`), con `tiene_correo` y, con `id`, `para`, `asunto`, `mensaje`, `cv_texto`, además de lo que ya traía; sin `cv_path`.
  - `getOffer`: ya no firma ningún PDF (se quita `cvUrl`); devuelve `cv_text`, `cv_letter`, `cv_at` y los `email_*`.
- `actions.ts`: `deleteOffer` solo borra la fila (sin `removePaths`); `deleteOfferAndLeave` igual.
- `cv-pdf.ts` se borra, y con él su import en `tools.ts` y `offers.ts`; `package.json`/`package-lock.json` sin `pdf-lib` ni `@pdf-lib/fontkit` (`npm uninstall`). Revisa `next.config.ts` por si el trazado de `assets/fonts` para `/api/mcp/*` solo existía por el PDF de las ofertas: **las figuras y LinkedIn lo siguen usando, así que no se toca**.
- `tools.ts`: `guardar_correo_oferta` (nueva, avisa al móvil: «Correo para «T»», url `/empleo/oferta/<id>`); `guardar_cv_adaptado` con `cv` en texto (descripción: no se guarda ningún PDF, solo el texto; el PDF lo crea Claude en el chat; solo datos del CV real; `NO_INVENT`); `guardar_ofertas` (descripción: solo ofertas de los últimos 7 días, `publicada` obligatoria, y `para`, `asunto` y `mensaje` con fuente `correo`); `ver_ofertas` (solo visibles, `tiene_correo`). Los avisos de `guardar_ofertas` y los demás no cambian.
- `ask.ts`: `AskKind` gana `job_email`; `ASK_FIELDS`, `buildPrompt` y `describeRequest` completos; `job_search` y `job_mail` piden solo ofertas de los últimos 7 días y `publicada`; `job_mail` pide por cada empresa un asunto, un mensaje y la dirección; `job_adapt` sigue lo de §2.3 de la spec (texto con `guardar_cv_adaptado` y después PDF en el chat con el diseño del original, sin guardarlo en root). `job_email` no entra en `SAVED_KINDS`.

**T3.**
- `ofertas/page.tsx`: `searchParams` `edad` y `orden` se leen fuera, junto con `estado` y `fuente`, y se pasan como strings a la vista cacheada; dos `LinkPills` nuevos (antigüedad con contador: «7 días», «3 días», «Hoy»; y orden: «Mejor encaje», «Más nuevas») con `label` para el `aria-label`; en cada tarjeta, la etiqueta de antigüedad y el chip «Correo listo» si `hasEmail`.
- `oferta/[id]/page.tsx`: pestañas Encaje · Mi CV · Llamada · **Correo** · Oferta. «Correo» (panel nuevo): «Para», «Asunto» y el mensaje con `CopyButton` cada uno («Copiar dirección», «Copiar asunto», «Copiar mensaje»), la nota «Adjunta tu CV en PDF: pídele a Claude en el chat que lo cree (pestaña Mi CV)» y, sin correo, la explicación y el botón «Pedir correo» (`job_email` con el contexto de la oferta). «Mi CV» (`cv-panel.tsx`): `AskClaude` «Adaptar mi CV a esta oferta», el texto del CV adaptado (`Markdown` con `math={false}`) con «Copiar texto», la carta con «Copiar texto», la fecha y la nota «El PDF te lo crea Claude en el chat: descárgalo de la conversación»; **sin** enlace «Abrir PDF». Etiqueta de antigüedad en la cabecera.
- Todo con tokens y primitivas, sin hex; solo `http(s)` en los enlaces; los textos exactos los fijan los e2e del tester.

**T4.** `CLAUDE.md`: la sección «Ofertas de empleo» se actualiza (ventana de 7 días y su filtro y orden, correo por oferta y `guardar_correo_oferta`, CV adaptado en texto y PDF en el chat, sin `pdf-lib`, sin carpeta `ofertas` en Storage, migración `…_ofertas_ajustes.sql`; el stack sin `pdf-lib`). D-042 al final de `docs/decisiones.md`. Backlog #20 a «hecha» y `ESTADO.md` con el siguiente paso: aplicar la migración, subir, reconectar el conector y **borrar las carpetas `ofertas` del bucket `files`** en el panel de Supabase.

## Orden y reparto
T1 → T2 → T3 → T4 en secuencia. **Propuesta: 2 implementadores:** (A) T1 + T2, (B) T3 + T4, sin worktrees. Un commit por tarea (los hace el agente principal).

## Riesgos del plan
- **Retirar `cv-pdf.ts` y las dependencias** puede dejar imports sueltos: `tsc` y el build lo detectan.
- **Fecha efectiva en Madrid:** `created_at` es un instante; hay que convertirlo con `todayISO(new Date(created_at))` (como se hace con el CV) para que «hoy» no cambie de día a medianoche UTC.
- **Contadores cruzados de tres filtros** (estado, fuente y edad): se calculan en una sola pasada para no repetir lecturas; el e2e fija «Descartadas 1» como en la 016.
- **Tests de la 016 que cambian:** los adapta el tester antes del bloqueo; si algún comportamiento de la 016 que no toca esta spec dejara de cumplirse, es un fallo del cambio, no del test.
