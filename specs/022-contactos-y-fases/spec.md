# 022 · Contactos y fases de un cliente

Pedido por el usuario el 28 dic 2026: llamar cada semana a negocios (vender CitasWassap, con auditoría) y a empresas
(trabajo), y tener en root las fases a seguir con un cliente (primera reunión, formulario…).

## Qué hay
- Empresa › Contactos, con dos vistas: Venta y Trabajo.
- Fases con «qué hacer ahora», formulario de la primera reunión copiable y mensaje para pedir la auditoría a Claude.
- Llamadas de la semana, contadas de lunes a hoy.

## Criterios de aceptación
- CA-1: un contacto nuevo empieza en «Por llamar»; una fase de otro tipo no se guarda.
- CA-2: «Llamada hecha» suma una llamada a la semana y quita la próxima llamada si ya tocaba.
- CA-3: «Pasar a…» sigue el camino normal, sin «Volver a llamar» ni «No».
- CA-4: nadie ve los contactos de otro usuario (RLS).
- CA-5: Claude lee los contactos y los crea o edita por MCP; las notas se añaden sin borrar y no puede borrar contactos.

## Pendiente del usuario
Visto bueno a las fases. Después, aplicar `20261230000000_contactos.sql` **antes** de subir el código.
