# 024 · Imágenes de LinkedIn con plantilla propia

Estado: petición directa del usuario (2026-12-29).

## Qué cambia

- Todas las imágenes de los posts salen en vertical, **1080×1350**, con la misma plantilla: azul noche y celeste, Poppins y Karla (la identidad de javierm.dev), un titular grande, un solo elemento visual y la firma abajo («Javier Ruiz Molero» y «javierm.dev»). La firma es solo la del dueño: las de otra cuenta salen sin ella.
- Claude ya no dibuja la imagen entera en SVG: elige un **tipo** y pone el contenido en `imagen`. Tipos: `foto`, `lista`, `comparacion`, `barras`, `intervalos`, `proporcion`, `cifra` y `dibujo` (un SVG suyo dentro de la plantilla, en `imagen_svg`).
- Fotos (13) e iconos (79, de Lucide) van en el repo: no se descarga nada al generar.
- `guardar_post_linkedin` con `id` acepta solo lo que cambia: ya no hay que reenviar el texto para cambiar la imagen o el día. Editar sigue quitando la programación (spec 023).

## Criterios

- CA-1: cada tipo se dibuja en 1080×1350 (unit).
- CA-2: se rechaza un tipo, una foto o un icono fuera del catálogo, un intervalo al revés y una proporción imposible (unit).
- CA-3: con `id` y solo la imagen, se conservan título, texto, día y hora (integración).
- CA-4: sin `id` siguen siendo obligatorios título, texto, día y hora (unit).
