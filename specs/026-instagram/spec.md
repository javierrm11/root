# 026 · Instagram para vender

Estado: petición directa del usuario (2026-12-30). Decisión: D-050.

## Qué hace

1. **Posts que venden.** Pestaña Contenido › Instagram. Claude guarda por MCP carruseles (hasta 10 imágenes) o imágenes sueltas con su texto, día, hora y servicio. Solo venden servicios: citas por WhatsApp con IA, automatizar tareas, webs y tiendas, y programas a medida.
2. **Mensaje.** Para dueños de pymes, sin tecnicismos y en primera persona. Todo termina en la auditoría gratis por mensaje directo («Escríbeme AUDITORÍA»). Pruebas: la demo de citas y proyectos propios. Sin precios, clientes, testimonios ni cifras inventadas.
3. **Imágenes** (sustituidas por la spec 027). La plantilla de LinkedIn (1080×1350, firma javierm.dev) con tres tipos nuevos: `chat` (conversación marcada como «Ejemplo»), `pasos` y `cierre`.
4. **Publicar.** «Programar», «Programar todas» o «Publicar ahora», igual que LinkedIn. También se puede copiar el texto y abrir las imágenes.
5. **Conexión** en Ajustes, con la API oficial y gratis de Meta. «Unified Login», porque el «Instagram Login» ya no se ofrece a apps nuevas. Pide un portfolio comercial (gratis, sin verificar). El permiso no caduca por defecto.

## Criterios

- CA-1: guardar, editar solo lo que cambia, borrar con sus imágenes y salir en el calendario; hasta 10 imágenes, 5 hashtags y 2200 letras (unit e integración).
- CA-2: cada tipo de imagen se dibuja en 1080×1350 (unit).
- CA-3: el carrusel se publica en orden y una sola vez aunque haya dos pasadas a la vez (unit e integración).
- CA-4: un fallo no se reintenta; si la llamada final se corta, se dice que puede haber salido (unit e integración).
- CA-5: permiso cifrado, vuelta protegida, una sola cuenta compartida, aviso si el permiso caduca y cuentas separadas (unit e integración).

## Fuera de alcance

Reels, historias, contestar mensajes, métricas y anuncios.
