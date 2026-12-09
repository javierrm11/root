# Fix: repetir una tanda ya hecha

- Problema: una tanda de práctica terminada (test o desarrollo) no se puede volver a hacer. Solo se puede pedir otra a Claude. Para repasar lo mismo hay que pedirle una tanda nueva, y la nota anterior desaparece del recuerdo.
- Causa probable: no hay ninguna acción que vuelva a poner a cero las respuestas ni que copie una tanda. `finishPractice` (`src/features/estudios/actions.ts`) solo cierra, y `PracticeLive` muestra la tanda terminada en modo lectura (`src/app/(app)/estudios/practica/[id]/page.tsx`).
- Solución (sin cambiar el modelo de datos, el MCP ni crear pantallas): botón **«Repetir tanda»** en la pantalla de una tanda terminada. Crea una **copia** de la tanda con los mismos ejercicios (enunciado, opciones, correcta, resultado, pista y solución), todos sin responder, con el título «<título> · otra vez» (recortado a 120 letras), y abre la copia. La tanda original conserva sus respuestas y su nota.
  - Se puede repetir una repetición.
  - La copia cuenta como cualquier tanda: al terminarla manda la última nota (dominio y estado del tipo, como siempre).
  - Los ejercicios y las figuras no se duplican en el almacenamiento: las figuras ya se citan por id.
- Hecho cuando (será el test de regresión):
  1. `repeatPractice(setId)` crea una tanda nueva del mismo tipo y modalidad con los mismos ejercicios, en el mismo orden, y todos sin responder (`chosen_option`, `correct` y `answered_at` nulos; sin `finished_at`, `correct` ni `total`).
  2. La tanda original queda exactamente igual (respuestas y nota).
  3. El título de la copia es «<título> · otra vez» (con «Tanda N» si la original no tiene título) y no pasa de 120 letras.
  4. Una tanda de otro usuario no se puede repetir (error «Tanda no encontrada» y no se crea nada).
  5. En la pantalla, el botón sale solo en tandas terminadas.
