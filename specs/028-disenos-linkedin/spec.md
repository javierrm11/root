# 028 · Diseños de LinkedIn que se alternan

Estado: petición directa del usuario (2027-01-01), que vio los cinco diseños con un post suyo. Decisiones: D-052 (temas) y D-053 (diseños).

## Qué hace

1. **Cinco diseños** en 1080×1350 que sustituyen a la plantilla de la spec 024: `cambio`, `esquema`, `chats`, `editor` y `mapa`.
2. **Tres juegos de colores** por diseño: el mismo diseño no repite colores dos veces seguidas.
3. **Root obliga a alternar.** No guarda una imagen con el diseño de los dos posts de antes ni de los dos de después, y dice cuáles quedan libres. Mover un post de día no se bloquea, pero avisa si queda junto a otro igual.
4. **Temas:** los posts del dueño son de IA y programación (`LINKEDIN_TOPICS`).

## Criterios

- CA-1: los cinco diseños se dibujan en 1080×1350 con sus tres juegos de colores (unit) y se han mirado a ojo, también con los textos al máximo y al mínimo.
- CA-2: una tanda de 30 posts seguidos no repite diseño en tres posts ni colores en dos usos seguidos del mismo diseño, y siempre queda un diseño libre (unit).
- CA-3: las imágenes de la plantilla anterior no cuentan, y al cambiar la imagen de un post no cuenta la suya (unit).
- CA-4: `guardar_post_linkedin` rechaza un diseño repetido sin guardar nada, y `ver_posts_linkedin` dice el diseño de cada post (integración).
- CA-5: los carruseles de Instagram no cambian (usan las mismas ayudas de dibujo).

## Fuera de alcance

Carruseles de LinkedIn, elegir el diseño desde la app y redibujar solas las imágenes ya guardadas.
