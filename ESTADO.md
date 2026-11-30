# Estado

Orden: 002 → 003 → 001 (D-008).

| Spec | Título | Fase | Siguiente paso |
|------|--------|------|----------------|
| 002 | Tests, la base | hecha: en `main`, CI comprobado en verde y en rojo | — |
| 003 | Tests de los flujos clave | hecha: en `main`, CI en verde | — |
| 001 | Valorar una idea de proyecto con Claude | hecha: migración aplicada en producción y en `main` | Reconectar el conector en claude.ai y probar una idea de verdad |
| 004 | Imágenes de Claude en guías y ejercicios (+ tema rosa) | implementada en `feat/004-figuras-ejercicios`, sin commit; integración y e2e sin ejecutar | Commit y push (CI), aplicar `20261201000000_figuras.sql` en Supabase y fusionar |
| 005 | Registro y métricas del tiempo de estudio | implementada en `feat/005-tiempo-estudio` (sale de la 004), sin commit | Commit y push (CI), aplicar `20261202000000_tiempo_estudio.sql` y fusionar después de la 004 |
