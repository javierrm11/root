# Estado

Orden: 002 → 003 → 001 (D-008).

| Spec | Título | Fase | Siguiente paso |
|------|--------|------|----------------|
| 002 | Tests, la base | fusionada en `main`; CI en verde | Pendiente solo la comprobación en rojo de CA-64 |
| 003 | Tests de los flujos clave | implementada en `feat/003-tests-flujos`, sin commit | Commit y push para comprobar el CI (CA-42) |
| 001 | Valorar una idea de proyecto con Claude | spec aprobada | En espera: va después de la 003 (`/factory:plan 001`) |

## Última verificación (2026-11-30, local, spec 003)

- `npm test`: 240 tests de unit e integración, más 1 `it.fails` (backlog #4).
- `npm run test:e2e`: 69 en verde, con los 23 flujos nuevos en móvil (WebKit).
- `npm run lint`, `npx tsc --noEmit` y `npm run build`: sin errores.
