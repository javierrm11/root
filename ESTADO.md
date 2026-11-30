# Estado

Orden: 002 → 003 → 001 (D-008).

| Spec | Título | Fase | Siguiente paso |
|------|--------|------|----------------|
| 002 | Tests, la base | implementada en `feat/002-tests-base`, sin commit | Commit y push para comprobar el CI (CA-64: un test roto lo pone en rojo y luego en verde) |
| 003 | Tests de los flujos clave | pendiente de spec | `/factory:spec` |
| 001 | Valorar una idea de proyecto con Claude | spec aprobada | En espera: va después de la 003 (`/factory:plan 001`) |

## Última verificación (2026-11-30, local)

- `npm run test:unit`: 69 tests en 9 archivos.
- `npm run test:integ`: 170 tests en 6 archivos, más 1 `it.fails` (backlog #4).
- `npm run test:e2e`: 44 tests (móvil WebKit y escritorio Chromium).
- `npm run lint`, `npx tsc --noEmit` y `npm run build`: sin errores.
- CA-7: las 8 migraciones se aplican desde cero.
- CA-8: con Supabase parado, `test:integ` falla en 2 s con el mensaje esperado.
- El build de e2e no contiene la URL de producción.
