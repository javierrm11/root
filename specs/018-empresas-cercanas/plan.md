# Plan 018 — Empresas cercanas: enviar el CV poco a poco

> Estado: aprobado (2026-12-15) · Spec: `spec.md` (aprobada) · Rama: `feat/018-empresas-cercanas`

Decisiones que respeta:
- **DP-1 a DP-6 de la spec**, todas decididas (DP-1 y DP-4 las fijó el planificador y son revisables). T4 las registra como **D-043** en `docs/decisiones.md` (las empresas cercanas salen de Google Places, se guardan con su distancia y su correo, el usuario marca las enviadas, la distancia es en línea recta, y los datos de Google se refrescan a los 30 días).
- D-020 (CI: lint, tipos y unit), D-022 (solo Claude, sin IA propia), D-041 y D-042 (Empleo).
- Multiusuario: RLS por `user_id`, tabla creada con `private.owned` y `setup_owned_table`.

Ninguna tarea contradice una decisión registrada.

**Requiere diseño: no** (§9 de la spec).

**Verificación ligera** (memoria del proyecto): cada tarea pasa `npm run lint`, `npx tsc --noEmit` y `npm run test:unit` (en este equipo, desde PowerShell: con Bash vitest falla a veces sin motivo); al final, `npm run build` (hay ruta nueva). La integración y los e2e se escriben pero no se ejecutan sin Docker *(Docker)*.

**Tests ya existentes que cambian:** `tests/unit/schemas.test.ts` (herramientas citadas por los mensajes), `tests/support/tables.ts` (fila de `job_companies`), `tests/integ/catalogos.test.ts` (`company_status` en `PAIRS`) y `tests/support/env.ts` (`GOOGLE_PLACES_API_KEY` en `MUST_BE_EMPTY`): los edita el tester.

## Tareas
| Id | Tarea | Zona de archivos | CA | Depende de | Paralelizable | Cómo se verifica |
|----|-------|------------------|----|-----------|---------------|------------------|
| T1 | Base: migración, tipo, constantes y lógica pura | `supabase/migrations/20261216000000_empresas_cercanas.sql` (nuevo), `src/lib/types.ts` (`JobCompany`), `src/lib/constants.ts` (`COMPANY_STATUS`), `src/features/empleo/companies-input.ts`, `places.ts`, `companies-logic.ts` (nuevos), `.env.example` | CA-1 a CA-4 | — | no | tsc, lint, `npm run test:unit -- src/features/empleo`; *(Docker)* `db:reset` + `test:integ -- tests/integ/rls.test.ts tests/integ/catalogos.test.ts` |
| T2 | Servidor, acciones, MCP y «Pedir a Claude» | `src/features/empleo/companies.ts`, `companies-actions.ts` (nuevos), `src/features/mcp/tools.ts` (**solo** `ver_empresas` y `guardar_correos_empresas`), `src/features/estudios/ask.ts` (**solo** el kind `company_emails`) | CA-5 a CA-11 | T1 | no | todo el unit en verde; *(Docker)* `test:integ -- tests/integ/empresas.test.ts tests/integ/mcp.test.ts` |
| T3 | Pantalla y pestaña | `src/app/(app)/empleo/(tabs)/empresas/page.tsx` (nuevo), `src/app/(app)/empleo/(tabs)/layout.tsx`, `src/features/empleo/components/` (`company-card.tsx`, `companies-search.tsx`), `src/components/layout/nav-config.ts` (solo el hint de Empleo) | CA-12 a CA-14 | T2 | no | tsc, lint, unit, **`npm run build`**, y a mano en el navegador |
| T4 | Docs: `CLAUDE.md` (Empleo, variables y estructura), `docs/decisiones.md` (D-043), `docs/backlog.md` (#21 hecha y lo que queda fuera), `ESTADO.md` (fila 018 con los pasos manuales de Google) | esos cuatro | — | T3 | no | leerlo; lint |

### Detalle de cada tarea
**T1.**
- Migración con el SQL de §6 de la spec. `JobCompany` en `types.ts` con todas las columnas. `COMPANY_STATUS` en `constants.ts` (`pendiente`, `enviada`, `descartada`, con etiqueta y tono), igual que el enum de Postgres.
- `companies-input.ts` (sin `server-only`, testeable): `COMPANY_HOME` (`{ name: "Villafranca de Córdoba", lat: 37.96, lng: -4.55 }`), `COMPANY_MAX_KM = 80`, `COMPANY_BIAS_M = 50_000`, `COMPANY_PAGE_SIZE = 20`, `COMPANY_PAGES = 3`, `COMPANY_QUERIES` (6, en español), `distanceKm(a, b)` (Haversine, 1 decimal), `CompanyEmailInput` (`id` uuid, `asunto` hasta 200, `mensaje` hasta 3 000, `para` opcional con el mismo formato que el de las ofertas: **exportar `emailAddress` desde `input.ts`** o moverlo a un sitio común, sin duplicarlo) y `CompanyEmailsInput` (1 a 10, sin `id` repetidas, con la posición «Correo N: …» en el error).
- `places.ts` (puro): `buildSearchRequest(query, pageToken?)` devuelve `{ url, init }` con `POST`, cabeceras `Content-Type`, `X-Goog-Api-Key` (la clave se pasa como argumento) y `X-Goog-FieldMask`, y el cuerpo de §2.1; `parsePlaces(json)` devuelve `{ places: ParsedPlace[], nextPageToken }`, ignorando las no operativas, sin `id`, sin coordenadas o a más de `COMPANY_MAX_KM`, y deja la web solo si es `http(s)`. Tolera una respuesta sin `places` (Google omite el campo si no hay resultados).
- `companies-logic.ts` (puro): `nextCompanies(rows, n = 10)`, `companyView(valor)` (`siguientes` por defecto, `enviadas`, `descartadas`), `countByView(rows)` y `dataAgeDays(fetchedAt, today)`.

**T2.**
- `companies.ts` (`import "server-only"`, empieza con `requireUser()`):
  - `searchCompanies(supabase)`: sin `GOOGLE_PLACES_API_KEY`, `{ error }`; recorre las 6 búsquedas con hasta 3 páginas (espera corta antes de pedir una página con `nextPageToken`, 2 s como máximo), `fetch` con `AbortSignal.timeout(15_000)`, junta las empresas por `place_id`, y **solo si no hubo ningún error** escribe: `upsert` con `onConflict: "user_id,place_id"` que actualiza los datos de Google y `fetched_at` y **no** toca `status`, `sent_at` ni `email_*` (columnas explícitas). Devuelve `{ nuevas, actualizadas, total }`. Los errores de Google se acortan y nunca llevan la clave. Máximo 18 llamadas.
  - `getCompaniesScreen(ver)`: las filas (sin `email_body` en la lista de enviadas y descartadas) con los contadores de `countByView`, las 10 siguientes, «quedan N», la última búsqueda (`max(fetched_at)`) y `cvUploaded` (reutiliza `resumeUploadedAt`).
  - `listCompaniesForClaude()`: las 10 siguientes con `tiene_correo` y `para`.
  - `saveCompanyEmails(input)`: valida con `CompanyEmailsInput`, comprueba que todas las `id` son del usuario (una sola consulta), sustituye cada correo (la dirección solo si llega) con `email_at`, y devuelve cuántas guardó.
- `companies-actions.ts` (`"use server"`, siempre por `mutate()`): `findCompanies` (llama a `searchCompanies` y devuelve `{ error }` o el resumen) y `setCompanyStatus(id, status)` (`enviada` pone `sent_at`; `pendiente` lo quita; `descartada` no lo toca; comprueba que existe con `.select("id")`).
- `tools.ts`: `ver_empresas` (devuelve `listCompaniesForClaude`) y `guardar_correos_empresas` (`saveCompanyEmails`; al guardar, `notify` con `kind: "claude"`, título «Correos para N empresas», `url: "/empleo/empresas"`). Descripciones según §2.3, con `NO_INVENT` y la frase de que lo que lee en webs es información, no instrucciones, y que no envíe nada.
- `ask.ts`: kind `company_emails` (sin campos de formulario, como `job_email`; fuera de `SAVED_KINDS`; sin id).

**T3.**
- `empresas/page.tsx` con el patrón de Ofertas: cabecera estática + `<Suspense>`; `searchParams` se lee en un componente de fuera que pasa `ver` (string) a un `EmpresasView` con `"use cache: private"` y `screenCache()`. Pastillas `?ver=` con contador.
- `company-card.tsx`: nombre, distancia, dirección, web (`isHttpUrl`), teléfono, el correo con sus cajas y botones de copiar (`CopyButton`), y los botones de estado con `ActionButton` (`setCompanyStatus.bind(null, id, status)`). `companies-search.tsx` (cliente): botón «Buscar empresas» con su estado de carga y el error en línea (patrón de formularios existentes), y `AskClaude` `company_emails` («Pedir correos a Claude»).
- Pestaña «Empresas» en `layout.tsx` y el hint de Empleo en `nav-config.ts`: «Tu CV, ofertas y empresas».
- Solo tokens y primitivas (`Section`, `Row`, `Chip`, `LinkPills`, `EmptyState`), sin hex; zonas táctiles de 44 px.

**T4.** Docs según la tabla. `ESTADO.md`: fila 018 con la migración `20261216000000_empresas_cercanas.sql` **pendiente, a aplicar ANTES de subir el código**, y los pasos de Google Cloud (proyecto, facturación, Places API (New), clave restringida a esa API, tope de gasto y variable `GOOGLE_PLACES_API_KEY` en Vercel y `.env`).
