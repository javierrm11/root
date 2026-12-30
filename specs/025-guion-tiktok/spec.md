# 025 · Ideas de la víspera y guion de TikTok

Estado: petición directa del usuario (2026-12-30). Decisión: D-049.

## Qué hace

1. **Días de vídeo.** Lunes, miércoles y viernes de partida para el dueño; se cambian en Contenido › Ideas. Para las demás cuentas, ninguno hasta que los elijan.
2. **La víspera, 5 ideas.** Las guarda Claude por MCP: solo, con una tarea programada en Claude cuyo mensaje da la app, o con el botón «Pedir 5 ideas a Claude». Llega un aviso.
3. **El usuario elige una.** Se crea el vídeo con grabar, editar y publicar ese día. Las otras 4 pasan a «No elegidas». «Elegir otra idea» lo deshace.
4. **Guion con Claude.** «Pedir el guion a Claude» en la ficha. Cada parte lleva segundos, plano (a cámara, pantalla o recurso), lo que dices, lo que se ve, texto en pantalla y consejo. Además, lo que hay que preparar, la descripción de TikTok y 5 hashtags, con botón de copiar.

## Criterios

- CA-1: días de partida y siguiente día de vídeo (unit).
- CA-2: estados sin ideas → elegir → sin guion → listo, y su aviso en Hoy y en el cron (unit).
- CA-3: exactamente 5 ideas, sin repetir entre sí ni con las anteriores; no pisa las que hay sin `reemplazar` (unit e integración).
- CA-4: exactamente 5 hashtags distintos; descripción de hasta 2200 letras con ellos (unit).
- CA-5: elegir crea el vídeo de ese día, un segundo vídeo se rechaza y otra cuenta no puede tocarlo (integración).
- CA-6: guardar el guion pasa el vídeo de «Guion» a «Grabar» (integración).

## Fuera de alcance

Publicar en TikTok desde root, métricas y editar las partes del guion a mano (los cambios se le piden a Claude).
