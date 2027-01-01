# 029 · Diseños de Instagram que se alternan

Estado: petición directa del usuario (2027-01-01): los carruseles pendientes se veían todos iguales. Decisión: D-054.

## Qué hace

1. **Cuatro diseños** de carrusel con composición y colores propios y **la misma letra** (Poppins, titulares en extra negrita; pedido por el usuario el 2027-01-01): `movil` (el de la spec 027), `revista`, `cartel` y `chat`. Cada uno dibuja los siete tipos de diapositiva y tiene dos juegos de colores.
2. **Root los alterna solo.** El diseño no es el de los dos posts de antes ni el de los dos de después; entre los libres, sale el que hace más que no se usa. Claude no lo elige.
3. Al redibujar un post se conserva su diseño si no choca. Cambiarlo de día no se bloquea, pero avisa si queda junto a otro igual.

## Criterios

- CA-1: los cuatro diseños dibujan todos los tipos en 1080×1350, también con los textos al máximo y al mínimo (unit), y se han mirado a ojo.
- CA-2: en 24 posts seguidos no se repite diseño en tres posts ni colores en dos usos seguidos del mismo diseño (unit).
- CA-3: las imágenes anteriores cuentan como `movil` y siguen valiendo (unit).
- CA-4: `guardar_post_instagram` guarda el diseño en el nombre del archivo y `ver_posts_instagram` lo devuelve (integración).

## Fuera de alcance

Elegir el diseño desde la app y redibujar solas las imágenes ya guardadas.
