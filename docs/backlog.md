# Backlog

Orden acordado: #2 → #3 → #1 (D-007, D-008).

| # | Feature | Spec | Estado | Notas |
|---|---------|------|--------|-------|
| 1 | Valorar una idea de proyecto con Claude («Pedir a Claude» en cada idea: análisis + notas sugeridas) | `specs/001-valorar-idea-claude` | hecha | Migración aplicada; reconectar el conector en claude.ai |
| 2 | Tests, la base: vitest, Supabase local y Playwright; unit de toda la lógica pura; RLS de todas las tablas; MCP y cron; e2e de login; GitHub Actions | `specs/002-tests-base` | hecha | En `main`, CI en verde (y comprobado en rojo) |
| 3 | Tests de los flujos clave de cada módulo, con Playwright | `specs/003-tests-flujos` | hecha | En `main`, CI en verde |
| 4 | Las FK no pasan por RLS: B puede crear una fila colgada de un padre de A si conoce su uuid (no ve datos de A, pero se borraría con él). Arreglo posible: políticas `with check` que comprueben que el padre es propio, o FK compuestas `(id, user_id)` | — | pendiente | Hallazgo de la 002; test `it.fails` en `tests/integ/rls.test.ts` |
| 5 | Pasar axe por las pantallas que visitan los flujos (ficha de asignatura, repaso, tanda, entreno, vídeo, proyecto) | — | pendiente | Spec 003 (DP-7) |
| 6 | La URL del conector en Ajustes sale con `https` en local (`x-forwarded-proto ?? "https"`). En Vercel está bien | — | pendiente | Hallazgo de la 003 |
| 7 | Hoy calcula `inboxCount` y no lo enseña: añadir el contador de la bandeja o quitar el cálculo | — | pendiente | Hallazgo de la 003 |
| 8 | Imágenes de Claude en guías y ejercicios (recorte del boletín y dibujo propio, en PNG) | `specs/004-figuras-ejercicios` | hecha | En `main` |
| 9 | Registrar el tiempo de estudio por asignatura y tema, con métricas | `specs/005-tiempo-estudio` | hecha | En `main`; integración y e2e sin ejecutar |
| 10 | «Pedir a Claude» con formulario, que abre Claude y guarda las peticiones usadas | `specs/006-pedir-a-claude` | hecha | Idea del usuario (2026-11-30) |
| 11 | Quitar las flashcards (pestaña, repaso, tabla, tipo de tarea del plan y `ts-fsrs`) | `specs/008-quitar-flashcards` | hecha | Petición del usuario (2026-12-01); la tabla se dejó sin usar |
| 12 | Series personalizadas en el gym: peso, repeticiones y tipo de cada serie, en la rutina y en el entreno | `specs/009-series-personalizadas` | hecha | Petición del usuario (2026-12-01) |
| 13 | Temas de cada examen (los cálculos usan solo esos temas) y dominio del tema automático (tipos, tandas, contenidos y boletines), con ajuste a mano | `specs/010-examenes-por-temas-y-dominio-auto` | hecha | Petición del usuario (2026-12-03): mejoras 1 y 7 de la revisión de Estudios |
| 14 | Resumen del tema escrito por Claude (pestaña «Resumen», MCP `ver_resumen_tema` y `guardar_resumen_tema`, figuras del tema) | `specs/011-resumen-tema` | hecha | Petición del usuario (2026-12-05); decisiones delegadas |
| 15 | Método de la profesora en guías (o «Método Claude»), título en cada tanda y tandas editables por Claude | `specs/012-metodo-profesora-titulos-editar-tandas` | hecha | Petición del usuario (2026-12-06) |
| 16 | Currículum en PDF con recomendaciones de Claude (mejorar, adaptar a una oferta, qué aprender) | `specs/013-curriculum` | hecha | Petición del usuario (2026-12-08) |
| 17 | Fórmulas del tema: pestaña «Fórmulas» con título, fórmula y explicación; las rellenan Claude (MCP) y el usuario a mano | `specs/014-formulas-tema` | hecha | Petición del usuario (2026-12-12) |
| 18 | Publicaciones de LinkedIn escritas por Claude: texto listo para pegar, imagen dibujada, día y hora recomendados, pestaña en Contenido | `specs/015-linkedin` | hecha | Petición del usuario (2026-12-13) |
| 19 | Empleo: la sección Currículum pasa a «Empleo» con pestañas Currículum y Ofertas; radar de ofertas (portales y correo por «Pedir a Claude», guion de llamada), porcentaje de encaje con lo que falta o no cuadra, y CV adaptado en PDF | `specs/016-empleo-ofertas` | hecha | Petición del usuario (2026-12-13). En `main`; integración y e2e sin ejecutar |
| 20 | Ofertas: solo las de los últimos 7 días (filtros y orden por más nuevas), correo (asunto y texto) para enviar el CV por cada empresa y CV adaptado solo en texto, sin PDF guardado | `specs/017-ofertas-ajustes` | hecha | Petición del usuario (2026-12-14). En `main`; integración y e2e sin ejecutar |
| 21 | Envío escalonado del CV a empresas cercanas a Villafranca de Córdoba (de más cerca a más lejos, 10 cada vez, tecnología y digitales; el usuario marca las enviadas). Fuente de la lista: **Google Places** (decidido 2026-12-15) | `specs/018-empresas-cercanas` | hecha | Petición del usuario (2026-12-14). En `main`; integración y e2e sin ejecutar |
| 22 | Ofertas, pulido de la 017: «resucitar» una oferta oculta que vuelve a salir publicada en los últimos 7 días (hoy el dedupe la omite), cambiar «borra o descarta» por «borra» en el aviso del tope (hay que adaptar el test CA-14) y etiquetar con `dl`/`dt`/`dd` el panel Correo | — | pendiente | Revisión de la 017 (2026-12-15) |
| 23 | Empresas cercanas: ampliar el radio con otros centros (Córdoba capital, Jaén…) y otros sectores | — | pendiente | Spec 018 (fuera de alcance, 2026-12-15) |
| 24 | Modo examen: tanda sin solución con cuenta atrás opcional, que Claude corrige con las fotos del usuario y guarda la nota sobre 10 (con 8 o más, el tipo pasa a dominado) | `specs/019-modo-examen` | hecha | Petición del usuario (2026-12-27). Integración y e2e sin ejecutar; migración `20261228000000_modo_examen.sql` pendiente de aplicar |
| 25 | Publicar en LinkedIn desde root con el botón «Programar» (API oficial, gratis) | `specs/023-publicar-linkedin` | programada, sin desplegar | Petición del usuario (2026-12-29) |
| 26 | Imágenes de LinkedIn con plantilla propia (1080×1350, fotos, iconos y firma javierm.dev) | `specs/024-imagenes-linkedin` | hecha | Petición del usuario (2026-12-29). Integración sin ejecutar |
| 27 | TikTok: 5 ideas la víspera, elección y guion completo con Claude | `specs/025-guion-tiktok` | hecha | Petición del usuario (2026-12-30). Integración sin ejecutar |
| 28 | Instagram para vender: carruseles escritos por Claude, programados y publicados desde root | `specs/026-instagram` | hecha | Petición del usuario (2026-12-30). Integración sin ejecutar |
| 29 | Carruseles de Instagram con estilo propio: móvil con el producto, portadas de foto y orden visual fijo | `specs/027-carruseles-instagram` | hecha | Petición del usuario (2026-12-31). Integración sin ejecutar |
| 30 | Cinco diseños de imagen para LinkedIn que se alternan, y posts de IA y programación | `specs/028-disenos-linkedin` | hecha | Petición del usuario (2027-01-01). Integración sin ejecutar |
| 31 | Cuatro diseños de carrusel para Instagram que se alternan | `specs/029-disenos-instagram` | hecha | Petición del usuario (2027-01-01). Integración sin ejecutar |
