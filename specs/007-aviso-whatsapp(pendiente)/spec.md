# Spec 007 — Resumen diario por WhatsApp

> Estado: borrador · Fecha: 2026-12-01 · Rama: `feat/007-aviso-whatsapp`

## 1. Resumen
Cada mañana llega a tu WhatsApp un mensaje con lo que tienes que hacer hoy (el mismo resumen que hoy sale por push), usando solo la **API oficial de WhatsApp Business (Cloud API)**. Es un canal más de los avisos, con su interruptor en Ajustes. Para el dueño y su pareja, cada uno con su número.

## 2. Qué es legal y qué cuesta (investigado el 2026-12-01)
| Vía | ¿Legal? | ¿Gratis? | Veredicto |
|---|---|---|---|
| **Cloud API oficial, número de prueba de Meta** | Sí | Sí: hasta 5 destinatarios y no pide tarjeta para plantillas | **Recomendada** para 2 usuarios. Es un entorno de pruebas: Meta puede cambiarlo |
| Cloud API oficial, número propio | Sí | No del todo: una plantilla «utility» en España ronda **0,017 €** (≈ 0,50 €/mes por usuario; cifra de terceros, sin confirmar en Meta) | Plan B si el de prueba deja de servir |
| Mensaje libre dentro de la ventana de 24 h | Sí | Sí: 1 000 mensajes de servicio/mes gratis por número. **Desde el 1-oct-2026 ya no son gratis sin límite** | No sirve: exige que tú escribas antes cada día |
| Baileys, whatsapp-web.js, CallMeBot y similares | **No**: manejan tu WhatsApp personal con un cliente no oficial, contra las condiciones; pueden bloquear la cuenta | Sí | **Descartada** |
| Telegram (bot) | Sí | Sí, sin límites reales | Alternativa si WhatsApp no convence (ver DP-1) |

Reglas de Meta que condicionan el diseño:
- Un mensaje que empieza el negocio, fuera de la ventana de 24 h, **solo puede ser una plantilla aprobada** (categoría «utility»). El texto fijo va en la plantilla y lo variable en parámetros.
- Hace falta el **consentimiento** de quien lo recibe: lo da cada uno activando el interruptor en Ajustes.
- Con el número de prueba, un destinatario que no esté en la lista da el error 131030.

## 3. Idea detallada
1. En **Ajustes › Avisos** sale «WhatsApp»: campo de teléfono (con prefijo) e interruptor. Al activarlo se manda un mensaje de prueba.
2. El cron de la **mañana** (el que ya manda el resumen por push) manda además la plantilla `plan_del_dia` con tres parámetros: fecha, plan de hoy (tareas separadas por « · », máx. ~900 caracteres) y aviso de examen próximo (o «—»).
3. Respeta «No molestar de noche» y los interruptores de cada tipo de aviso que ya existen. El de la **tarde** no se manda por WhatsApp (solo push) para no gastar plantillas.
4. Si falla el envío, el aviso sigue guardado en la campana y por push; el fallo se anota y no rompe el cron.
5. Si te contesta algo al número, no se hace nada (no hay bot).

## 4. Criterios de aceptación
| Id | Dado | Cuando | Entonces | Nivel |
|----|------|--------|----------|-------|
| CA-1 | un resumen con tareas, saltos de línea y > 900 caracteres | se monta el parámetro de la plantilla | sin saltos de línea ni tabuladores, con tope y terminado en «…» | unit |
| CA-2 | un teléfono escrito de varias formas (`612 34 56 78`, `+34612345678`, `0034…`) | se normaliza | queda en formato internacional sin `+` ni espacios; uno inválido se rechaza | unit |
| CA-3 | usuario con WhatsApp activo | corre el cron de la mañana | se llama a la API con su número, la plantilla y los parámetros (fetch simulado) | integ |
| CA-4 | usuario con WhatsApp desactivado, o sin teléfono | corre el cron | no se llama a la API | integ |
| CA-5 | la API responde error | corre el cron | el aviso queda guardado y mandado por push, y el cron termina bien | integ |
| CA-6 | hora de «No molestar» | corre el cron de la mañana | se manda en la pasada que toca, nunca de noche | integ |
| CA-7 | A guarda su teléfono | B lee sus ajustes | B no lo ve (RLS) | integ |
| CA-8 | el cron de la tarde | corre | no se manda nada por WhatsApp | integ |
| CA-9 | las pruebas | arrancan con `WHATSAPP_TOKEN` en el entorno | la guardia de producción se niega, como con Gemini y el push | unit |
| CA-10 | Ajustes | se activa el interruptor con un teléfono válido | se guarda y sale «Mensaje de prueba enviado» | e2e (API simulada) |

## 5. Fuera de alcance
- Responder desde WhatsApp o chatear con Claude por ahí.
- Usar un cliente no oficial o tu WhatsApp personal como emisor.
- Mensajes de marketing, grupos o más de un resumen al día.
- Plantillas por tipo de aviso (solo el resumen de la mañana).

## 6. Cómo se implementaría
- **Enfoque:** `lib/whatsapp.ts` (como `lib/push.ts`): `sendWhatsApp(phone, params)` con `fetch` a `https://graph.facebook.com/<versión>/<PHONE_NUMBER_ID>/messages`, y funciones puras para normalizar teléfono y montar parámetros. `lib/notify.ts` lo llama al entregar el resumen de la mañana.
- **Backend:** Server Action `saveWhatsApp(phone, enabled)` vía `mutate()` y prueba de envío. Sin ruta nueva.
- **Frontend:** bloque «WhatsApp» en Ajustes, al lado de `PushSetup`.
- **Alternativas descartadas:** mensaje libre en ventana de 24 h (exige que escribas tú); librerías no oficiales (contra las condiciones).
- **A hacer por el dueño, una sola vez:** crear la app en developers.facebook.com, añadir WhatsApp, apuntar los teléfonos (suyo y de su pareja) como destinatarios, **crear y esperar la aprobación de la plantilla `plan_del_dia`** (categoría utility), generar un token permanente con un usuario del sistema (el temporal caduca en horas) y ponerlo en Vercel.

## 7. Cambios en datos y API
- **Base de datos:** migración nueva `…_whatsapp.sql`: en `settings`, `whatsapp_phone text` y `whatsapp_enabled boolean default false`. Fila mínima actualizada en `tests/support/tables.ts` si hace falta.
- **Variables:** `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` (y `WHATSAPP_TEMPLATE`, por defecto `plan_del_dia`) en `.env.example`. El servidor de e2e las recibe explícitas y la guardia las prohíbe.
- **API externa:** Graph API de Meta, solo `POST /messages`.

## 8. Choques con la app actual
- CLAUDE.md dice que los avisos van por push: pasarán a «push y, si se activa, WhatsApp».
- El servidor de e2e y `tests/support/env.ts` deben incluir las variables nuevas.

## 9. Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| Meta cambia o retira los límites del número de prueba | Media | Medio | Plan B con número propio (~0,5 €/mes por usuario); el código no cambia |
| La plantilla es rechazada o tarda | Media | Bajo | Texto sencillo y claramente de «utility»; mientras, sigue el push |
| El token caduca o se revoca | Media | Medio | Token de usuario del sistema; el fallo se anota y el push sigue |
| Meta considera el resumen «marketing» y lo cobra más caro | Baja | Bajo | Plantilla sin promoción ni llamadas a comprar |
| Precio de España distinto del que da la investigación | Media | Bajo | Confirmar en la tarifa oficial de Meta antes de pasar al plan B |

## 10. Requiere diseño
**no**: un campo y un interruptor en Ajustes con componentes que ya existen.

## 11. Puntuación
| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 6/10 | El push ya existe; WhatsApp es más cómodo de ver en iPhone y no depende de la PWA instalada |
| Impacto en el objetivo del proyecto | 5/10 | Mejora la constancia, no añade función |
| Urgencia / desbloquea otras | 2/10 | |
| **Importancia** | **4,3/10** | |
| **Esfuerzo** | **4/10** | Medio día de código + trámites con Meta |
| **Prioridad** | **4,0** | |

## 12. Decisiones pendientes
| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿WhatsApp o Telegram? | WhatsApp (oficial, trámites con Meta) · Telegram (bot, 100 % gratis y sin plantillas) · ambos | Si lo único que importa es gratis y fácil, Telegram; si quieres WhatsApp, esta spec (media) | |
| DP-2 | ¿Número de prueba de Meta o propio? | Prueba (gratis, frágil) · propio (~0,5 €/mes por usuario, estable) | Empezar con el de prueba (media) | |
| DP-3 | ¿También el aviso de la tarde? | Solo mañana · mañana y tarde | Solo mañana (alta) | |
