# 020 · Rediseño «Tallo»

Pedido el 2026-12-27: aplicar la dirección A («Tallo») del lienzo de diseño
(https://claude.ai/artifact/XY2iUaqTbqVDUMrrYxeBWz) manteniendo la fuente actual (Plus Jakarta Sans).

## Qué cambia

- **Paleta** `tallo` (verde), por defecto. Las demás siguen en Ajustes.
- **Tarjetas** sin sombra, con borde fino y 20 px de radio; botones, chips y pestañas en pastilla.
- **Navegación móvil:** Hoy · Semana · + · Áreas. Pantalla nueva `/areas`. En tablet y ordenador, menú lateral con
  Hoy, Semana y los módulos.
- **Hoy:** una sola lista «Tu día» ordenada por hora (plan, agenda, contenido, gym y hábitos), con «Ahora».
- **Fichas:** cabecera sin fondo de color.
- **Estudios, Finanzas, Ofertas y entreno:** tarjetas propias, «Por cobrar» destacado y casillas redondas.

## Criterios de aceptación

1. `/` muestra «Tu día» con lo de todas las áreas en orden; marcar un nudo guarda y se queda marcado.
2. La barra del móvil lleva a Hoy, Calendario, captura rápida y Áreas; desde Áreas se llega a cada módulo.
3. El orden del tallo y cuándo un vídeo está hecho tienen tests unit (`features/hoy/thread.test.ts`).
4. No cambia la base de datos ni las herramientas MCP.

## Fuera de alcance

La barra «en marcha» de la dirección C.

## Verificación

Lint, tipos y unit. Los tests e2e están adaptados a la nueva navegación pero **sin ejecutar**.
