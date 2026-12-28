# 021 · Sección Empresa, separada de los proyectos personales

Pedido por el usuario el 28 dic 2026: no ha usado clientes ni freelance, sí ideas y proyectos personales. Quiere una sección
solo personal y otra, fija en la barra inferior, para la empresa.

## Qué cambia
- **Proyectos** (`/proyectos`): solo lo personal, con dos pestañas (Proyectos · Ideas).
- **Empresa** (`/empresa`): Proyectos · Ideas · Clientes · Finanzas. En la barra inferior: Hoy · Semana · + · Empresa · Áreas.
- Columna `scope` (`personal` | `empresa`) en `projects` e `ideas`. Lo existente queda en personal, salvo proyectos con cliente o facturas.

## Criterios de aceptación
- CA-1: una idea o un proyecto creado en una sección solo sale en esa sección.
- CA-2: «Pasar a Empresa» mueve la idea (y el proyecto que salió de ella); «Pasar a Personal» la devuelve.
- CA-3: un proyecto con cliente es de la empresa.
- CA-4: la ficha personal no pide cliente ni presupuesto y no enseña €/hora ni facturas.
- CA-5: las horas personales no cuentan en Finanzas ni en el objetivo «Horas freelance».
- CA-6: las rutas viejas de Clientes y Finanzas redirigen a Empresa.

## Despliegue
Aplicar `supabase/migrations/20261229000000_ambito_empresa.sql` en Supabase **antes** de subir el código.
