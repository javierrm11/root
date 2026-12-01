# Fix: Brote no cambia de color con el tema

- Problema: al cambiar de paleta en Ajustes, toda la app cambia de color menos Brote, que sigue verde. Se ve en la cabecera de Hoy, el menú lateral y los avisos vacíos.
- Causa probable: `src/components/ui/brote.tsx:7-9` tiene los verdes del cuerpo y las hojas fijos (`LEAF`, `LEAF_DARK`, `BODY`).
- Hecho cuando:
  - El cuerpo y las hojas de Brote (y los puntos del ánimo `piensa`) salen del color de acento de la paleta activa, en claro y oscuro. El cuerpo es un tono más claro que las hojas, para que la cara se siga viendo.
  - La cara, los mofletes y las estrellas de `celebra` no cambian.
  - El icono de la app sigue verde: `next/og` no conoce la paleta y el iPhone guarda el icono al instalar.
