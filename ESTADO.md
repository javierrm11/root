# Estado

Orden: 002 → 003 → 001 (D-008).

| Spec | Título | Fase | Siguiente paso |
|------|--------|------|----------------|
| 002 | Tests, la base | hecha: en `main`, CI comprobado en verde y en rojo | — |
| 003 | Tests de los flujos clave | hecha: en `main`, CI en verde | — |
| 001 | Valorar una idea de proyecto con Claude | hecha: migración aplicada en producción y en `main` | Reconectar el conector en claude.ai y probar una idea de verdad |
| 004 | Imágenes de Claude en guías y ejercicios (+ tema rosa) | hecha: en `main`, CI completo en verde | Reconectar el conector y probar una figura en producción |
| 005 | Registro y métricas del tiempo de estudio | en `main`; integración y e2e sin ejecutar (D-020) | Probarlo en el iPhone |
| 006 | Pedir a Claude con formulario, abrirlo y reutilizar peticiones | en `main`; integración y e2e sin ejecutar (D-020) | Probar el botón en Windows y iPad |
| 008 | Quitar las flashcards | en el árbol de trabajo, sin commit; lint y tipos en verde; migración, integración y e2e sin ejecutar | Probar la migración con `npm run db:reset` y desplegar el código antes de aplicarla en Supabase |
| 009 | Series personalizadas en el gym | en el árbol de trabajo, sin commit; lint y tipos en verde; migración, integración y e2e sin ejecutar | Probar la migración con `npm run db:reset` y desplegar justo después de aplicarla (se quitan las columnas viejas) |
| 010 | Temas de cada examen y dominio automático | hecha: en `main`, migración aplicada en producción; lint, tipos y unit en verde; integración y e2e sin ejecutar (D-020) | Probarlo en el iPhone: elegir temas en un examen y ver el dominio «auto» |
| 011 | Resumen del tema escrito por Claude | hecha: en `main`; revisión y seguridad aprobadas; lint, tipos, unit y build en verde; integración y e2e sin ejecutar (D-020); **migración `20261207000000_resumen_tema.sql` pendiente de aplicar en Supabase** | Aplicar la migración, reconectar el conector en claude.ai y pedir un resumen de prueba |
| 012 | Método de la profesora, títulos de tandas y tandas editables por Claude | hecha: en `main`; lint, tipos y unit en verde; integración y e2e sin ejecutar (D-020); **migración `20261208000000_metodo_guia_titulos_tandas.sql` pendiente de aplicar en Supabase** | Aplicar la migración, reconectar el conector en claude.ai y probar pidiendo una guía, una tanda y un cambio de tanda |
| 013 | Currículum con recomendaciones de Claude | hecha: en `main`; lint, tipos, unit y build en verde; integración y e2e sin ejecutar (D-020); **migración `20261209000000_curriculum.sql` pendiente de aplicar en Supabase** | Aplicar la migración, reconectar el conector y subir un CV de prueba |
| 014 | Fórmulas del tema (pestaña con título, fórmula y explicación; las rellenan Claude y tú) | hecha: en `main`; lint, tipos, unit y build en verde; integración y e2e sin ejecutar (D-020); **migración `20261210000000_formulas_tema.sql` pendiente de aplicar en Supabase: aplicarla ANTES de subir el código** | Aplicar la migración (si no está), reconectar el conector y probar la pestaña en el iPhone |
| 015 | Publicaciones de LinkedIn escritas por Claude (texto listo para pegar, imagen, día y hora recomendados) | hecha: en `main`; revisión y seguridad aprobadas; lint, tipos, unit y build en verde; integración y e2e sin ejecutar (D-020); **migración `20261213000000_linkedin_posts.sql` pendiente de aplicar en Supabase (si no está, el calendario global falla)** | Aplicar la migración, reconectar el conector y pedirle a Claude un post de prueba |
| 016 | Empleo: radar de ofertas (portales, correo y guion de llamada), % de encaje y CV adaptado en PDF | hecha: en `main`; revisión y seguridad aprobadas; lint, tipos y unit en verde; integración y e2e sin ejecutar (D-020); **migración `20261214000000_ofertas_empleo.sql` pendiente de aplicar en Supabase: aplicarla ANTES de subir el código** (si no, fallan las pantallas de Ofertas) | Aplicar la migración, reconectar el conector en claude.ai, probar una búsqueda y adaptar un CV |
| 017 | Ofertas: solo las de 7 días (con filtros y orden por más nuevas), correo con asunto y texto para enviar el CV, y CV adaptado solo en texto (el PDF lo crea Claude en el chat) | hecha: en `main`; revisión y seguridad aprobadas; lint, tipos y unit en verde; integración y e2e sin ejecutar (D-020); **migración `20261215000000_ofertas_ajustes.sql` pendiente de aplicar en Supabase: aplicarla ANTES de subir el código**; después, borrar a mano las carpetas `ofertas` del bucket `files` en el panel de Supabase para liberar Storage | Aplicar la migración, reconectar el conector en claude.ai, probar una búsqueda con fecha y un correo, y borrar las carpetas `ofertas` del Storage |
| 018 | Empresas cercanas: pestaña «Empresas» en Empleo con las empresas de tecnología y digitales de la zona de Villafranca de Córdoba (Google Places), de más cerca a más lejos y de 10 en 10, con el correo que escribe Claude y el envío que marcas tú | en desarrollo (build lanzado 2026-12-15), en la rama `feat/018-empresas-cercanas` | esperar al build |

## Fixes

| Fix | Fase | Siguiente paso |
|-----|------|----------------|
| Brote cambia de color con la paleta (`specs/fixes/2026-12-01-brote-color-paleta.md`) | hecha: en `main`; lint, tipos y unit en verde en local; integración y e2e sin ejecutar (D-020) | Ver Brote en el iPhone con varias paletas (Bosque, Rosa y Ciruela) |
| Repetir una tanda ya hecha (`specs/fixes/2026-12-09-repetir-tanda.md`) | hecha: en `main`; lint, tipos, unit y build en verde; integración sin ejecutar (D-020) | Probar «Repetir tanda» en el iPhone con una tanda terminada |
