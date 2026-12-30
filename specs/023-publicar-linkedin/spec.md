# Spec 023 — Publicar en LinkedIn desde root

> Estado: aprobada (2026-12-29) · Fecha: 2026-12-29 · Backlog: #25 · Rama: `feat/023-publicar-linkedin`

## 1. Resumen
Cada publicación de la pestaña «LinkedIn» (spec 015) gana el botón **«Programar»**. Al pulsarlo, root la publica
sola en tu perfil personal, con su imagen, el día y la hora que tiene. Se usa la API oficial de LinkedIn, gratis.
Cada usuario conecta su propia cuenta. **Nada sale sin que tú lo programes.**

## 2. Qué se ve

### 2.1 Ajustes › «LinkedIn»
- **Sin conectar:** botón «Conectar LinkedIn» y la nota «En el iPhone, conéctalo desde Safari o desde el ordenador».
- **Conectado:** «Conectado como <nombre> · caduca el <día>», con «Volver a conectar» y «Desconectar» (con
  confirmación; quita la programación de los posts pendientes).
- **Caducado:** chip «Caducado» y «Volver a conectar».
- Sin `LINKEDIN_CLIENT_ID` y `LINKEDIN_CLIENT_SECRET`: chip «Sin configurar», sin botones.

### 2.2 Tarjeta del post (Contenido › LinkedIn)
| Estado | Chip | Botones nuevos |
|---|---|---|
| Pendiente, hora futura | «Pendiente» | **«Programar»** |
| Pendiente, hora pasada | «Pendiente» o «Pasó el día» | **«Publicar ahora»** (confirma: «¿Publicar «T» ahora en LinkedIn?») |
| Programado | «Programado» | «Quitar programación» |
| Publicando | «Publicando» | ninguno |
| Falló | «No se publicó», con el motivo debajo | «Programar» o «Publicar ahora» |
| Publicado por root | «Publicado» | «Ver en LinkedIn» |

- «Copiar texto», «Marcar como publicado» y «Borrar» siguen como están. Sin LinkedIn conectado no hay botones
  nuevos; arriba sale «Conecta LinkedIn en Ajustes para programar».
- «Marcar como publicado» quita la programación.
- **«Programar todas (N)»** (añadido el 2026-12-30): encima de la lista, si hay dos o más posts pendientes con hora
  futura. Con confirmación. Programa solo los que se ven en pantalla; no entran los fallidos (puede que ya estén en
  LinkedIn) ni los que caen después de que caduque el permiso, que se cuentan debajo.

## 3. Reglas
- **Aprobación:** solo el usuario programa. Claude no tiene herramienta para programar ni para publicar.
- **Editar quita la programación:** si Claude cambia un post programado (`guardar_post_linkedin` con `id`), vuelve a
  «Pendiente» y la respuesta lo avisa. Se publica exactamente el texto que aprobaste.
- **Hora:** `publish_date` + `publish_time` en `Europe/Madrid`. El programador pasa cada 5 minutos.
- **Nunca dos veces:** antes de llamar a LinkedIn se reserva el post con una actualización atómica. **No hay
  reintentos automáticos.** Si la respuesta se pierde, queda como fallido con «Mira tu perfil antes de reintentar».
  Una reserva de más de 10 minutos sin resultado se trata igual.
- **Tarde no:** un programado con más de 6 horas de retraso no se publica; queda como «Se pasó la hora».
- **Permiso:** dura 60 días. «Programar» se rechaza si caduca antes de la hora del post («Vuelve a conectar
  LinkedIn: el permiso caduca antes de ese día»).
- **Avisos** (interruptor «Grabar o publicar hoy»): al publicar, al fallar, y 7 y 1 día antes de que caduque el
  permiso. El resumen de la mañana dice «LinkedIn: «T» sale solo a las 9:00» para los programados.

## 4. Criterios de aceptación
Ningún test llama a LinkedIn: en integración se simula `fetch`.

| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | un día y una hora de Madrid | se calcula el instante de publicación | es correcto en invierno, en verano y en los días de cambio de hora | unit |
| CA-2 | un post en cada estado | se calculan su estado y sus botones | salen los de la tabla de 2.2 | unit |
| CA-3 | un token | se cifra y se descifra | se recupera; el texto cifrado no lo contiene; con otra clave o alterado, falla | unit |
| CA-4 | un usuario conectado | pulsa «Programar» en un post futuro, y después «Quitar programación» | se guarda `scheduled_at` y luego vuelve a nulo | integ |
| CA-5 | sin conexión, con el permiso caducado o que caduca antes | «Programar» | error con su motivo; no se programa | integ |
| CA-6 | un post programado cuya hora ha llegado, con imagen | pasa el programador | sube la imagen, crea la publicación pública con el texto exacto, guarda `published_at` y la referencia, y avisa | integ |
| CA-7 | el mismo post | el programador pasa dos veces a la vez | solo hay una publicación | integ |
| CA-8 | LinkedIn responde con error, o no responde | pasa el programador, y vuelve a pasar | queda como fallido con su motivo, avisa una vez y no se reintenta | integ |
| CA-9 | un programado con 7 horas de retraso, y uno futuro | pasa el programador | ninguno se publica; el primero queda como «Se pasó la hora» | integ |
| CA-10 | un post programado | Claude lo edita por MCP | deja de estar programado y la respuesta lo avisa | integ |
| CA-11 | los usuarios A y B | B intenta programar o publicar un post de A, o leer su conexión | no cambia ni ve nada; A publica con su propio token | integ |
| CA-12 | `/api/cron/linkedin` | se llama sin `CRON_SECRET` | responde 401 | integ |
| CA-13 | la respuesta de LinkedIn al conectar | `state` distinto, permiso denegado o sin sesión | no se guarda nada | integ |
| CA-14 | un permiso que caduca en 7 días y en 1 | pasa el cron de la mañana | hay un aviso cada vez | integ |
| CA-15 | una cuenta conectada (sembrada) y un post futuro, en el móvil | pulsa «Programar», recarga y pulsa «Quitar programación» | el chip es «Programado» y vuelve a «Pendiente» | e2e |

## 5. Cómo se implementaría
- **Conexión (OAuth):** `app/api/linkedin/conectar` y `app/api/linkedin/callback`. Las dos exigen sesión y el `state`
  va en una cookie `httpOnly`. Permisos `openid profile w_member_social`. El identificador de la persona sale de
  `GET /v2/userinfo`. Redirección: `<origen>/api/linkedin/callback`.
- **Token:** tabla `linkedin_accounts`, cifrado con AES-256-GCM y una clave derivada de `LINKEDIN_CLIENT_SECRET`
  (no hay variable extra). Nunca va al navegador ni a Claude.
- **Publicar:** `features/contenido/linkedin-publish.ts` (`server-only`): `POST /v2/assets?action=registerUpload`,
  subida de la imagen (solo a un `uploadUrl` de `linkedin.com`) y `POST /v2/ugcPosts` con visibilidad pública.
- **Programador:** `app/api/cron/linkedin` (Bearer `CRON_SECRET`). Con la clave secreta busca qué usuarios tienen
  posts vencidos y entra como cada uno con `runAsUser`. Sin ella, solo el dueño.
- **Lógica pura:** `linkedin-publish-logic.ts` (instante, estados, caducidad y cifrado).
- **Resto:** `linkedin-actions.ts` (`schedulePost`, `unschedulePost`, `publishNow`, `disconnectLinkedin`),
  `linkedin.ts`, la tarjeta, Ajustes, el cron de la mañana y `tests/support/env.ts` (las dos claves nuevas deben
  estar vacías en tests).

## 6. Datos y despliegue
- Migración `20261231000000_publicar_linkedin.sql`:
  - `linkedin_posts`: `scheduled_at`, `claimed_at`, `publish_error`, `linkedin_urn`;
  - tabla `linkedin_accounts` (`like private.owned`, una por usuario): `member_urn`, `name`, `token`,
    `expires_at`. Con su fila mínima en `tests/support/tables.ts`.
- `supabase/manual/linkedin_cron.sql`: activa `pg_cron` y `pg_net` y crea la tarea de cada 5 minutos, que solo llama
  a root si hay algo pendiente. **Se ejecuta a mano** porque lleva la URL y `CRON_SECRET` (guardado en Vault); no
  va en las migraciones.
- Variables: `LINKEDIN_CLIENT_ID` y `LINKEDIN_CLIENT_SECRET` (Vercel y `.env.example`). Necesita además
  `CRON_SECRET` y, para tu pareja, `SUPABASE_SECRET_KEY`.
- **Orden:** migración → subir el código → ejecutar el SQL del programador → conectar en Ajustes.

## 7. Choques con la app actual
- La spec 015 dejaba «publicar desde la app o por su API» fuera de alcance: esta spec lo cambia (decisión nueva,
  D-047). Los textos de `CLAUDE.md` y de la herramienta `guardar_post_linkedin` se actualizan.
- El chip «Pasó el día» y el calendario no cambian.

## 8. Riesgos
| Riesgo | Mitigación |
|--------|-----------|
| Publicación duplicada o no deseada (es visible al momento) | Aprobación manual, reserva atómica, sin reintentos, límite de 6 horas y aviso al publicar |
| El permiso caduca cada 60 días (LinkedIn no lo renueva solo a apps como esta) | Avisos 7 y 1 día antes; no deja programar más allá |
| LinkedIn cambia o retira `ugcPosts` | Todo lo de LinkedIn en un solo archivo; «Copiar texto» sigue funcionando |
| El programador de Supabase deja de llamar | Los posts no salen tarde (límite de 6 horas); se ve «Programado» con el día pasado |
| Integración y e2e sin ejecutar (sin Docker, D-020) | La publicación real se prueba a mano con un post antes de darla por buena |

## 9. Fuera de alcance
Páginas de empresa, carruseles, vídeo y documentos, varias imágenes, métricas, comentarios, editar o borrar en
LinkedIn lo ya publicado, y que Claude programe.

## 10. Requiere diseño
No: una sección en Ajustes y botones y chips con las primitivas de siempre.

## 11. Puntuación
| | Nota |
|---|---|
| Valor para el usuario | 7/10 |
| Impacto en el proyecto | 5/10 |
| Urgencia | 3/10 |
| **Importancia** (media) | **5/10** |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **5/10** |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **5,0** |

## 12. Decisiones (aprobadas las recomendadas, 2026-12-29)
Ya decidido por el usuario (2026-12-29): se publica **desde root**, gratis, con el botón **«Programar»** en cada post.

| # | Pregunta | Recomendación | Alternativa |
|---|----------|---------------|-------------|
| DP-1 | ¿Quién dispara la hora? | `pg_cron` de Supabase cada 5 minutos | Cron de Vercel: gratis solo una vez al día, no respeta la hora |
| DP-2 | ¿Qué API? | `ugcPosts`: la que documenta «Share on LinkedIn», sin versión que caduque | `/rest/posts`: más nueva, pero obliga a subir de versión cada año |
| DP-3 | ¿Quién ve las publicaciones? | Público | Solo contactos |
| DP-4 | ¿Editar quita la programación? | Sí | No: saldría un texto que no has leído |
| DP-5 | ¿Botón «Publicar ahora» cuando ya pasó la hora? | Sí | No: habría que pedirle a Claude que cambie el día |
| DP-6 | ¿Aviso al publicar? | Sí | Solo avisar de los fallos |
