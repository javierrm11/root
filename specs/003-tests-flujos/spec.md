# Spec 003 — Tests de los flujos de cada módulo (e2e con Playwright)

> Estado: implementada (pendiente de comprobar el CI, CA-42) · Fecha: 2026-11-30 · Backlog: #3 · Rama: `feat/003-tests-flujos` · Bloquea a: spec 001

## 1. Resumen

La 002 dejó montadas las tres capas de tests, el smoke de las pantallas principales y un helper para sembrar datos, pero ningún e2e recorre un flujo completo: crear, marcar, pasar de fase, terminar una sesión en directo y comprobar que lo hecho se ve en las otras pantallas y sigue ahí al recargar. Esta spec añade unos 21 recorridos con Playwright, de 1 a 3 por área: Hoy (captura rápida, bandeja, hábitos y agenda), Estudios (con el repaso de flashcards y la tanda de práctica), Proyectos, Contenido, Gym (con el entreno en directo), Objetivos, Calendario y avisos, y Ajustes. Solo corren en el proyecto `movil` (iPhone con WebKit). Es para el dueño y para los agentes que programan por él. Cubre lo que no cubre ninguna otra capa: el camino del navegador tras cada acción (`updateTag` + `refresh()`), la caché de pantallas (`"use cache: private"` y `staleTimes`) y `useRefreshOnLeave`. Va antes de la 001 (D-007, D-008).

## 2. Idea detallada

Aquí el «usuario» es quien desarrolla: el dueño o un agente. La app no cambia de comportamiento, salvo los arreglos pequeños que destapen los tests (D-010).

**Qué se ejecuta**

- `npm run test:e2e` sigue como hasta ahora: build en `.next-e2e`, `next start` en el puerto 3100 con `TZ=UTC` y el navegador en `Europe/Madrid`.
- Los flujos nuevos viven en `tests/e2e/flujos/` y solo los ejecuta el proyecto `movil`. El proyecto `escritorio` los ignora (DP-8) y se queda con lo que ya tenía: login, smoke, API y a11y.
- En CI corren en el mismo job `integracion` (D-009). No hay job nuevo.

**Cómo es un test de flujo (reglas comunes que da la infraestructura de T1)**

1. **Usuario propio** (DP-1, DP-2). Cada test recibe un usuario desechable (`e2e-<id>@root.test`), creado con la API de administración (`SUPABASE_SECRET_KEY` de `.env.test`). El test inicia sesión con él en `/login` y empieza en `/`. Al terminar, pase o falle, el usuario se borra: la cascada de `user_id` se lleva sus filas y su carpeta de Storage se vacía a mano.
   - **Por qué:** casi todas las pantallas muestran totales del usuario (widgets de Hoy, racha, campana, «Entreno en curso», totales de Finanzas, media de Objetivos, contadores del calendario). Con el dueño compartido entre trabajadores en paralelo, esos totales no se podrían comprobar.
   - El dueño fijo solo se usa en un caso de solo lectura (CA-41). La pareja fija no se toca, porque su `mcp_secret` lo usan los tests de integración.
2. **Datos de partida.** Se siembran con `seed()` / `clientFor()` (`tests/e2e/support/seed.ts`) con el cliente del propio usuario, así que RLS aplica. La siembra va **antes** de la primera navegación del test. Si se siembra con la página ya abierta, se vuelve a cargar con `page.goto`: la caché del navegador (5 min) enseñaría la versión anterior, y eso es el comportamiento esperado de la app, no un fallo.
3. **«Sin recargar» frente a «persiste».**
   - «Sin recargar» significa ir con clics en enlaces (barra inferior, pestañas, enlaces de vuelta): navegación de cliente, que es donde la caché puede enseñar datos viejos.
   - «Persiste» significa `page.reload()` y comprobar lo mismo.
4. **Fechas.** «Hoy» es `todayISO()` de `src/lib/dates.ts` (Europe/Madrid), calculado al empezar el test. Las fechas relativas (`hoy+10`…) usan `addDays`. Los textos de fecha esperados se construyen con los mismos helpers (`formatShortDay`, `formatLongDay`, `capitalize`, `countdown`). Ningún CA comprueba el saludo de Hoy ni el resaltado «ahora» de la agenda, que dependen de la hora.
5. **Diálogos y errores.** La fixture de página:
   - acepta los `window.confirm` (Playwright los descarta por defecto, y entonces no se borraría nada);
   - hace fallar el test si salta un `window.alert` (así avisan de un error `ActionButton`, `Review` y `PracticeLive`), si hay un `pageerror` o si aparece «Algo ha fallado».
6. **Selectores.** Solo rol, etiqueta y texto, sin `data-testid` (002). Notas para el implementador:
   - Los sheets son `<dialog>` con `aria-label` = su título. Los campos se buscan **dentro** del sheet abierto, porque hay etiquetas repetidas (p. ej. «Grabar» es a la vez una pastilla de «Fase» y el campo de fecha en «Editar vídeo»).
   - Las pastillas (`ChoicePills`) son radios `sr-only`: se pulsan por su texto.
   - El anunciador de rutas de Next también es `role=alert`: se filtra por texto, como en `login.spec.ts`.
7. **Gemini y push sin clave** (D-011). Lo que depende de ellos se comprueba por su estado «sin clave»: la sección «Con IA» no aparece y Ajustes enseña «Sin clave» y el aviso de las claves VAPID. Ningún flujo de la UI manda push, así que «No molestar de noche» no afecta a ningún CA.
8. **Portapapeles.** Los botones `CopyButton` («Pedir a Claude», «Copiar URL»…) no se prueban: WebKit de Playwright no deja leer el portapapeles.

**Recorridos (el detalle está en los CA)**

| Archivo | Test | CA |
|---|---|---|
| `infra.spec.ts` | La fixture crea y borra el usuario | CA-2 |
| | La fixture falla con un `alert` y acepta los `confirm` | CA-3 |
| `hoy.spec.ts` | Captura rápida → bandeja → clasificar y borrar | CA-4, CA-5, CA-6 |
| | Hábito nuevo marcado en Hoy | CA-7 |
| | Bloque de agenda | CA-8 |
| `estudios.spec.ts` | Asignatura → tema → dominio → examen, y su reflejo en Hoy | CA-9, CA-10, CA-11 |
| | Plan de hoy en Hoy y reorganizar lo atrasado | CA-12, CA-13 |
| | Subir un boletín a un tema (si DP-3 = A) | CA-19 |
| `estudios-directo.spec.ts` | Flashcard nueva y repaso en directo | CA-14, CA-15 |
| | Tanda de práctica: guardar a medias, suspender y dominar | CA-16, CA-17, CA-18 |
| `proyectos.spec.ts` | Cliente → proyecto → feature → horas | CA-20, CA-21, CA-22 |
| | Factura y Finanzas | CA-23 |
| | Idea puntuada → proyecto | CA-24 |
| `contenido.spec.ts` | Idea → guion → grabar, en Pipeline y en Hoy | CA-25, CA-26 |
| `gym.spec.ts` | Rutina → entreno en directo → salir sin terminar | CA-27, CA-28, CA-29 |
| | Terminar y empezar otro con el peso de la última vez | CA-30 |
| `objetivos.spec.ts` | Objetivo conectado al dominio de una asignatura | CA-31 |
| | Objetivo manual y validación | CA-32, CA-33 |
| `calendario.spec.ts` | Un día con elementos de varias áreas, y el filtro | CA-34, CA-35 |
| `avisos.spec.ts` | Campana, marcar como leídos y cancelar uno programado | CA-36 |
| `ajustes.spec.ts` | Gemini, push, interruptores y paleta | CA-37, CA-38 |
| | Conector propio y cerrar sesión | CA-39, CA-40 |
| | Conector del dueño (solo lectura) | CA-41 |

En total son 23 tests: 2 de infraestructura y 21 de flujos (20 si DP-3 = B).

**Ambigüedades y crítica del brief**

- «Unos 20 tests» y «1–3 recorridos por módulo» encajan con 8 áreas. Para no pasar de ahí, quedan fuera pantallas enteras: Exámenes (la pestaña), Historial, Progreso, Cuerpo, Revisión, el calendario de Contenido con las ventanas, y Gastos y periodos de Finanzas (sección 4).
- «Hoy con captura rápida y bandeja»: Hoy calcula `inboxCount` pero no lo enseña en ningún sitio. A la bandeja se llega por el menú de Brote («Abrir menú» → «Bandeja de entrada»). No se añade ningún contador.
- «Ajustes»: el conector del dueño usa `MCP_SECRET` y el de los demás su propio secreto (fase 8). Se prueban los dos: el del dueño solo leyendo, para no tocar al usuario compartido.

## 3. Criterios de aceptación

Notas para leer la tabla:

- «El usuario» es el usuario desechable del test (DP-1).
- `hoy` = `todayISO()` al empezar el test.
- «Sin recargar» y «persiste» tienen el significado de la sección 2 (regla 3).
- Todos los e2e corren en el proyecto `movil`.
- Los textos entre comillas son los que existen hoy en el código. Si DP-4 = A cambia alguno, el CA se actualiza con el texto nuevo.

| Id | Dado | Cuando | Entonces | Nivel de test (unit/integ/e2e/a11y) |
|----|------|--------|----------|-------------------------------------|
| **Infraestructura** | | | | |
| CA-1 | `playwright.config.ts` con los flujos en `tests/e2e/flujos/` | se ejecuta `npx playwright test --list --project escritorio` y después `--project movil` | la primera lista no contiene ningún archivo de `tests/e2e/flujos/`, y sigue listando `login`, `smoke`, `api` y `a11y`; la segunda contiene todos los de la tabla de la sección 2 | estático |
| CA-2 | la fixture `usuario` | un test crea con ella una asignatura y sube un objeto a `<userId>/prueba.txt`, y al acabar el test se consulta Auth y Storage con la clave secreta | durante el test, `/` responde con sesión (no redirige a `/login`) y el email cumple `^e2e-[0-9a-f]{8}@root\.test$`. Después, `auth.admin.getUserById(userId)` no devuelve usuario, `subjects` no tiene filas de ese `user_id` y la carpeta `<userId>/` está vacía | e2e |
| CA-3 | la fixture de página | la página ejecuta `confirm("¿Seguro?")` y después `alert("fallo")` | `confirm` devuelve `true`; el `alert` hace fallar el test con un mensaje que contiene «fallo» (se comprueba con `test.fail()`); un `pageerror` o el texto «Algo ha fallado» también lo hacen fallar | e2e |
| **Hoy: captura rápida, bandeja, hábitos y agenda** | | | | |
| CA-4 | el usuario en `/` | pulsa «Captura rápida», escribe solo espacios en «Qué quieres apuntar» y pulsa «Guardar» | el sheet «Captura rápida» sigue abierto con un `role=alert` «Escribe algo», y la bandeja sigue vacía | e2e |
| CA-5 | el usuario en `/` | en «Captura rápida» escribe un texto único, elige el tipo «Idea» y pulsa «Guardar»; después pulsa «Abrir menú» → «Bandeja de entrada» | el sheet se cierra; `/bandeja` muestra una fila con ese texto y el chip «Idea»; persiste | e2e |
| CA-6 | dos notas en la bandeja (la de CA-5 y otra creada igual) | pulsa «Marcar como clasificado» en la primera, y después «Borrar» (con confirmación) en la segunda | la primera desaparece sin recargar; tras borrar la segunda sale «Bandeja vacía»; persiste | e2e |
| CA-7 | el usuario en `/habitos` | añade con «Nuevo hábito…» un hábito de nombre único, vuelve a Hoy con la barra inferior y pulsa el hábito en la sección «Hábitos» | antes de pulsar, sin recargar: el hábito sale en Hoy con `aria-pressed="false"`, el aside dice «0 de 1» y los widgets «Hábitos de hoy» y «Racha» dicen «0/1» y «0 días». Después de pulsar: `aria-pressed="true"`, «1 de 1», «1/1» y «1 día». Persiste. Al volver a pulsarlo, vuelve a «0 de 1» | e2e |
| CA-8 | el usuario en `/` | en «Agenda» pulsa «Añadir»; en el sheet «Nuevo bloque» rellena «Qué vas a hacer», «Empieza» 09:00, «Termina» 10:00 y la categoría «Gym», y guarda. Después pulsa el bloque y, por último, «Quitar bloque» | el campo «Día» venía relleno con `hoy` (aunque el servidor corre en UTC); el bloque sale en la agenda con «09:00» y el subtítulo «Gym»; al pulsarlo queda con `aria-pressed="true"` y persiste; al quitarlo sale «Nada con hora para hoy…» y persiste | e2e |
| **Estudios** | | | | |
| CA-9 | el usuario en `/estudios` | pulsa «Añadir asignatura», pone un nombre único y pulsa «Crear»; abre la asignatura; añade con «Nuevo tema…» un tema | la asignatura sale en la lista sin recargar; su ficha tiene un `h1` con el nombre; el tema sale con el chip «Sin empezar» | e2e |
| CA-10 | la asignatura de CA-9 con su tema | despliega el tema y pulsa «Dominio 3» | el grupo «Dominio 3 de 5» existe, el chip del tema es «Repasar» y la cifra «Dominio» de la ficha es «60 %». Persiste. En `/estudios`, sin recargar, la fila de la asignatura muestra «60 %» | e2e |
| CA-11 | la asignatura de CA-9 | en «Exámenes» pulsa «Añadir», elige «Parcial», pone la fecha `hoy+10` y guarda; después va a Hoy con la barra inferior | en la ficha sale «Parcial · <nombre>» con el chip «10 d», y la cifra destacada es «10 d» con la etiqueta «Parcial». En Hoy, sin recargar, el widget «Próximo examen» dice «<nombre> · Parcial» y «10» «días» | e2e |
| CA-12 | el usuario en `/estudios/plan` (sin tareas) | pulsa «Añadir», escribe un título único con el día `hoy` y guarda; va a Hoy; marca la tarea en «Tu plan de hoy»; vuelve a Estudios › Plan con la barra inferior y la pestaña | en Plan sale la sección «Hoy, <formatLongDay(hoy)>» con «0/1». En Hoy, «Brote dice: Hoy toca <título>.» y el aside «0 de 1». Tras marcar: «1 de 1» y «¡Plan de hoy completado!». En Plan, sin recargar, «1/1». Persiste | e2e |
| CA-13 | una tarea sembrada con `day = hoy−1` y `done = false`, sin exámenes | abre `/estudios/plan` y pulsa «Reorganizar» | antes sale la sección «Atrasadas · 1» con la tarea; después la sección «Atrasadas» desaparece y la tarea sale bajo «Hoy, <formatLongDay(hoy)>». En Hoy no aparece «tarea atrasada». Persiste | e2e |
| CA-14 | una asignatura sembrada, sin tarjetas | en `/estudios/flashcards` pulsa «Nueva tarjeta», elige la asignatura, rellena «Pregunta» y «Respuesta» y pulsa «Crear» | la baraja de esa asignatura muestra el chip «1 para hoy» sin recargar | e2e |
| CA-15 | la tarjeta de CA-14 | pulsa la baraja, «Mostrar respuesta» y «Fácil»; después «Volver a las barajas» | sale «Tarjeta 1 de 1» y después el texto de la respuesta; tras «Fácil» sale «¡Al día!». En `/estudios/flashcards`, **sin recargar**, la baraja dice «Al día» y ya no es un enlace (comprueba `useRefreshOnLeave`). Persiste, y `/estudios/repasar/<id>` enseña «¡Al día!» | e2e |
| CA-16 | sembrados: asignatura, tema, un tipo de ejercicio (`pendiente`) y una tanda `test` con 2 ejercicios de 3 opciones (`correct_option = 1`) | abre `/estudios/practica/<id>`, elige la opción correcta del ejercicio 1 y recarga la página | antes de recargar: «Ejercicio 1 de 2», y tras responder la opción correcta queda marcada y sale «1 respondidos». Tras recargar: «Ejercicio 2 de 2» y «1 respondidos» (la respuesta se guardó sin refrescar) | e2e |
| CA-17 | otra tanda `test` sembrada para el mismo tipo, con 2 ejercicios | responde mal los dos y pulsa «Terminar»; después «Ver la guía» | sale «0/2», «Necesitas 2 para dominarlo» y «Repasa la guía…»; en `/estudios/ejercicio/<id>`, sin recargar, el botón «Practicando» del grupo «Estado» tiene `aria-pressed="true"` y la tanda sale como «Terminada» con el chip «0/2» | e2e |
| CA-18 | la tanda de CA-16 | responde bien el ejercicio 2, pulsa «Terminar» y después «Ver la guía»; recarga la tanda | sale «2/2», «¡Dominado!» y «Tipo de ejercicio dominado. Has dominado todos los tipos del tema.»; en la página del tipo, sin recargar, «Dominado» tiene `aria-pressed="true"` y la tanda tiene el chip «2/2»; al recargar la tanda sale otra vez el resumen «2/2» (no vuelve a empezar) | e2e |
| CA-19 | (si DP-3 = A) una asignatura con un tema, y `tests/e2e/fixtures/boletin.pdf` (un PDF pequeño con texto) | en el tema pulsa «Subir PDF o boletín», elige «Boletín», adjunta el PDF y pulsa «Subir»; pulsa el chip de estado; recarga; pulsa «Borrar archivo» | sale la fila con el nombre, «Boletín» y el chip «Pendiente», y la cifra «Boletines» es «0/1»; el chip pasa a «En curso» y persiste; en 15 s como mucho (recargando) la fila dice «Claude puede leerlo»; al borrar, la fila desaparece y en Storage no queda nada en `<userId>/subjects/<subjectId>/` | e2e |
| **Proyectos** | | | | |
| CA-20 | el usuario en `/proyectos/clientes` | pulsa «Añadir cliente», pone un nombre único y pulsa «Crear»; en la pestaña Proyectos pulsa «Añadir proyecto», pone un nombre único, elige ese cliente, escribe «Presupuesto (€)» 1000 y pulsa «Crear»; abre el proyecto | el cliente sale en la lista; el proyecto sale en «En marcha» con el chip «En curso»; la ficha tiene el `h1` con el nombre y el subtítulo empieza por el nombre del cliente | e2e |
| CA-21 | el proyecto de CA-20 | en «Features» pulsa «Añadir», escribe una feature con la columna «Por hacer» y guarda; pulsa «Mover a En curso» y después la pestaña «En curso» del tablero | la pestaña «Por hacer» cuenta 1; tras moverla, «En curso» cuenta 1 y «Por hacer» 0, y en «En curso» sale la feature; la cifra «Features» es «0/1». Persiste | e2e |
| CA-22 | el proyecto de CA-21 | en «Horas» pulsa «Apuntar», escribe «Horas» 2.5 y una nota, y pulsa «Apuntar»; después va a Hoy | sale la fila con la nota y «2,5 h»; «Trabajadas» es «2,5 h» y «€/hora real» es «400 €/h» (presupuesto ÷ horas). En Hoy, sin recargar, la sección «Freelance» muestra el proyecto con «En curso: <feature>». Persiste | e2e |
| CA-23 | sembrados un cliente, un proyecto de ese cliente (sin presupuesto) y 2 h apuntadas | en la ficha, en «Facturas», pulsa «Registrar», escribe «Importe (€)» 500 y un «Número» único, y guarda; pulsa «Cambiar estado de la factura»; va a Proyectos › Finanzas | sale la factura con «Por cobrar», «Facturado» 500 € y «€/hora real» «250 €/h»; el estado pasa a «Cobrada» y persiste; en Finanzas (mes) las cifras son: «Facturado» 500 €, «Cobrado» 500 €, «Por cobrar» 0 € y «Horas trabajadas» «2 h». Los importes se comparan con `\s` por el espacio duro | e2e |
| CA-24 | el usuario en `/proyectos/ideas` | pulsa «Nueva idea», escribe un título único, pone «Dolor del problema» a 10 y pulsa «Guardar idea»; despliega la idea y pulsa «Convertir en proyecto»; vuelve a Ideas | en el sheet, «Puntuación» pasa de «5,0» a «5,9» en vivo; la idea sale en la lista con «5,9»; tras convertir, la URL es `/proyectos/proyecto/<uuid>`, el `h1` es el título y la ficha tiene el chip «Propuesta»; en Ideas, la idea tiene el enlace «Ver proyecto» y ya no el botón «Convertir en proyecto» | e2e |
| **Contenido** | | | | |
| CA-25 | el usuario en `/contenido/ideas` | pulsa «Nueva idea», rellena «La idea» y «Gancho (primeros 3 segundos)» con textos únicos y guarda; pulsa «Pasar a guion» | la URL es `/contenido/video/<uuid>`, el `h1` es el título, bajo «Gancho · 0–3 s» sale el gancho y existe el botón «Pasar a grabar»; en Ideas, sin recargar, la idea muestra «En el pipeline» | e2e |
| CA-26 | el vídeo de CA-25 | pulsa «Editar vídeo», pone en el campo de fecha «Grabar» `hoy` y un texto en «Desarrollo», y guarda; pulsa «Pasar a grabar»; va a Contenido › Pipeline y a Hoy | la cifra «Grabar» de la ficha es `formatShortDay(hoy)` y sale el desarrollo; el botón pasa a ser «Pasar a editar» y persiste; en Pipeline, la pastilla «Grabar» lleva a una lista con el vídeo y el chip «Grabar <formatShortDay(hoy)>»; en Hoy, la sección «Contenido» tiene la fila «Grabar · <título>» con el subtítulo «Hoy · Tutorial» | e2e |
| **Gym** | | | | |
| CA-27 | el usuario en `/gym/rutinas` | pulsa «Nueva rutina», pone un nombre único, marca el día de la semana de `hoy` (p. ej. «Lun») y pulsa «Crear»; en esa rutina pulsa «Añadir ejercicio» con un nombre único, «Series» 2 y «Repeticiones» 5, y pulsa «Añadir»; va a la pestaña Entreno | la rutina tiene el chip con ese día; sale la fila del ejercicio con «2 × 5»; en Entreno, sin recargar, «Hoy toca» muestra la rutina y el botón «Empezar entreno» | e2e |
| CA-28 | la rutina de CA-27 | pulsa «Empezar entreno»; escribe 100 en «Kilos, serie 1» y pulsa «Marcar serie 1»; recarga | la URL es `/gym/entreno/<uuid>`, el `h1` es la rutina con «Entreno en curso» encima, sale «0 de 2 series» y «Repeticiones, serie 1» vale «5»; tras marcar: «1 de 2 series» y `aria-pressed="true"`; tras recargar sigue igual (kilos «100», marcada y «1 de 2 series») | e2e |
| CA-29 | el entreno de CA-28 sin terminar | pulsa el enlace de vuelta «Gym»; después va a Hoy | en `/gym`, **sin recargar**: «Entreno en curso» con «Seguir entrenando», y en «Récords personales» el ejercicio con «100 × 5 · 1RM estimado» y el chip «117 kg» (comprueba `useRefreshOnLeave`); en Hoy, el widget de gym dice «Entreno en curso» | e2e |
| CA-30 | el entreno de CA-28 | pulsa «Seguir entrenando» y después «Terminar entreno»; vuelve a pulsar «Empezar entreno» | tras terminar está en `/gym` y sale otra vez «Hoy toca» con la rutina; el entreno nuevo tiene «Kilos, serie 1» = «100» y la columna «Anterior» de la serie 1 dice «100 × 5» | e2e |
| **Objetivos** | | | | |
| CA-31 | una asignatura sembrada con 2 temas de dominio 0 | en `/objetivos` pulsa «Nuevo objetivo», elige en «Cómo se mide» «Dominio de una asignatura (%)», en «Asignatura o ejercicio» «Asignatura · <nombre>», pone la «Meta» 100 y pulsa «Crear»; abre la asignatura, despliega el tema 1 y pulsa «Dominio 5»; vuelve a Hoy con la barra inferior y, desde «Abrir menú», a «Objetivos del trimestre» | el objetivo sale con el chip «0 %», «0 / 100 %» y el origen «Dominio de una asignatura (%) · <nombre>»; en Hoy, sin recargar, la sección «Objetivos del trimestre» lo muestra; en `/objetivos`, sin recargar, el chip es «50 %» y sale «50 / 100 %» | e2e |
| CA-32 | el usuario en `/objetivos` | crea un objetivo «Lo actualizo a mano» con la «Meta» 10, y con «Nuevo valor…» escribe 4 y pulsa «Añadir» | sale «4 / 10» y el chip «40 %»; la cifra «De media» es «40 %» y «Activos» es 1. Persiste | e2e |
| CA-33 | el sheet «Nuevo objetivo» | elige «Récord de un ejercicio (kg)», deja «Asignatura o ejercicio» en «—», pone la «Meta» 100 y pulsa «Crear» | el sheet sigue abierto con un `role=alert` «Elige la asignatura o el ejercicio», y no se crea ningún objetivo | e2e |
| **Calendario y avisos** | | | | |
| CA-34 | `D = hoy+2`, y sembrados para `D`: un examen parcial de la asignatura «A», una tarea del plan «T», un bloque de agenda «B» de categoría gym, un vídeo «V» con `publish_date = D` y una factura `emitida` con número «F» y `due_date = D` | abre `/calendario?dia=D` | la sección se titula `capitalize(formatLongDay(D))` y tiene, en cualquier orden, las filas «Examen parcial de A», «T», «B», «Publicar «V»» y «Vence la factura F»; el día `D` del mes tiene `aria-current="date"` | e2e |
| CA-35 | el caso de CA-34 | pulsa la pastilla «Estudios» y después la fila «Examen parcial de A» | la pastilla «Estudios» muestra 2; tras filtrar, solo quedan las filas del examen y de «T», y la URL lleva `area=estudios`; al pulsar el examen, la URL es `/estudios/asignatura/<id de A>` | e2e |
| CA-36 | sembrados un aviso de tipo `claude` ya llegado (`send_at` hace 1 h, sin leer, título único) y otro programado (`send_at` dentro de 1 día) | abre `/`, pulsa la campana, pulsa «Marcar como leídos», vuelve con «Hoy» y regresa a `/avisos`; pulsa «Cancelar aviso» en el programado | en Hoy, la campana es el enlace «Avisos, 1 sin leer»; en `/avisos` sale la sección «1 sin leer» con el título y la sección «Programados» con el otro; tras marcar: «Todo leído», y en Hoy, sin recargar, la campana es «Avisos»; tras cancelar, la sección «Programados» desaparece. Persiste | e2e |
| **Ajustes** | | | | |
| CA-37 | el usuario (sin fila en `settings`) en `/ajustes` | mira las secciones y pulsa la fila «Lo de mañana» de «Notificaciones» | «IA · Gemini» tiene el chip «Sin clave»; «Notificaciones» enseña «Faltan las claves VAPID en .env…»; el botón «Lo de mañana» pasa de `aria-pressed="true"` a `"false"` y persiste; «Entreno del día» sigue a `"false"` (su valor por defecto) | e2e |
| CA-38 | el usuario en `/ajustes` | elige la paleta «Bosque y ámbar» y el modo «Oscuro suave»; recarga | `<html>` tiene `data-palette="bosque"` y `data-mode="dark"`, los dos radios tienen `aria-checked="true"`, y tras recargar sigue igual | e2e |
| CA-39 | el usuario (no es el dueño) en `/ajustes` | pulsa «Crear mi conector»; manda `initialize` por HTTP a la ruta de la URL que sale; pulsa «Cambiar URL» (con confirmación) y vuelve a mandar `initialize` a las dos rutas | sale una URL que acaba en `/api/mcp/` + 48 caracteres hexadecimales (no se comprueba el esquema, ver sección 7); la primera llamada responde 200; tras cambiarla, la URL nueva es distinta, responde 200, y la vieja responde 404 | e2e |
| CA-40 | el usuario en `/ajustes`, con otra sesión abierta en otro dispositivo | pulsa «Cerrar sesión» y después abre `/` | acaba en `/login` las dos veces, y la otra sesión sigue valiendo (DP-5: B) | e2e |
| CA-41 | la sesión del **dueño** fijo (`storageState`), sin cambiar nada | abre `/ajustes` | «Claude · conector MCP» tiene el chip «Listo», la URL acaba en `/api/mcp/<MCP_SECRET de .env.test>` y no existen los botones «Crear mi conector» ni «Cambiar URL» | e2e |
| **Cierre** | | | | |
| CA-42 | la rama con la spec hecha | se hace push | el job `integracion` de CI pasa en verde, con todos los tests de `tests/e2e/flujos/` ejecutados en `movil` (ninguno en `skip` salvo los marcados `test.fail` según D-010), sin pasar de `timeout-minutes: 40` | estático (CI) |
| CA-43 | el repo con la spec hecha | se ejecutan `npm run lint`, `npx tsc --noEmit` y `npm run build` | los tres terminan sin errores e incluyen los archivos nuevos de `tests/e2e/` | estático |
| CA-44 | cada fallo real que destapen los tests | se revisa el cambio | los pequeños (D-010) están arreglados y su test pasa; los grandes tienen una fila nueva en `docs/backlog.md` y su test está marcado `test.fail()` con un comentario que cita el número del backlog | estático |
| CA-45 | el cambio terminado | se revisa `CLAUDE.md` | la sección «Tests» explica cómo escribir un flujo: la fixture `usuario`, sembrar antes de navegar, `hoy()` con `lib/dates.ts`, diálogos y «sin recargar» frente a «persiste»; y que los flujos solo corren en `movil` | estático (tarea del documentador) |

## 4. Fuera de alcance

- Los flujos en el proyecto `escritorio` (decisión del usuario): el escritorio se queda con login, smoke, API y a11y de la 002.
- Pantallas y funciones sin recorrido en esta spec:
  - Estudios: la pestaña Exámenes (calendario del mes), Historial (formación y certificados), editar y borrar asignaturas y temas, contenidos del tema (checklist), tipos de ejercicio añadidos a mano y portadas.
  - Proyectos: gastos, periodos de Finanzas (`?periodo=`), editar o borrar clientes y proyectos, y portadas.
  - Contenido: la pestaña Calendario con las ventanas de publicación, y crear un vídeo desde Pipeline.
  - Gym: Progreso (`BarChart`), Cuerpo (medidas y fotos), entreno libre, añadir series o ejercicios durante el entreno, y borrar entrenos.
  - Hábitos: borrar y archivar. Revisión semanal (Gemini).
- Todo lo que llama de verdad a Gemini (resúmenes, flashcards por tema, detección de tipos y revisión) y el envío real de push (D-011). Tampoco la suscripción push del navegador («Activar en este dispositivo»).
- Los botones que copian al portapapeles (`CopyButton`: «Pedir a Claude», «Pedir el plan a Claude», «Copiar URL»…): WebKit de Playwright no lo permite.
- El MCP y el cron por dentro (ya están en la integración de la 002). Aquí solo se llama a `initialize` para comprobar la URL de Ajustes (CA-39).
- Subir archivos, salvo el boletín de CA-19 si DP-3 = A. Quedan fuera las portadas, los certificados y las fotos de progreso.
- Análisis de accesibilidad con axe de las pantallas nuevas que visitan los flujos (DP-7).
- Tests visuales, de rendimiento, del service worker y del modo sin conexión, y `RefreshOnReturn` (volver a la app tras más de 1 min).
- Añadir `data-testid`, un contador de la bandeja en Hoy, o cambiar cualquier comportamiento que no sea un arreglo según D-010.
- Cambiar el alcance de «Cerrar sesión» (global o solo este dispositivo): es una decisión de producto (DP-5).
- Inyectar un reloj en el servidor para fijar «hoy» (ya estaba fuera en la 002).

## 5. Cómo se implementaría

- **Enfoque:** una carpeta `tests/e2e/flujos/` que solo ejecuta el proyecto `movil`, y una fixture de Playwright que da a cada test un usuario propio con sesión y una página «estricta» (acepta `confirm`, falla con `alert`, `pageerror` o «Algo ha fallado»). Cada flujo siembra lo que no es el objeto del test (con `seed()` de la 002), recorre la UI con selectores accesibles y comprueba dos cosas: lo que se ve sin recargar (navegación de cliente, caché de pantallas) y lo que persiste al recargar. Los arreglos pequeños que salgan siguen D-010.
- **Backend:** no se toca, salvo los arreglos de D-010. Zonas: cada tarea de módulo puede arreglar `src/features/<módulo>/` y sus páginas en `src/app/(app)/<módulo>/`; lo compartido (`src/lib/`, `src/components/`) solo en T8, para no pisarse.
- **Frontend (tests):**
  - `playwright.config.ts`:
    - proyecto `escritorio` con `testIgnore: /flujos\//` (DP-8);
    - `globalTeardown` (o una comprobación en `globalSetup`) para los usuarios `e2e-…` huérfanos (DP-6).
  - `tests/e2e/support/fixtures.ts` (nuevo): exporta `test` y `expect`. Lo que da:
    - fixture `usuario` (de test, DP-1). Crea el usuario con `auth.admin.createUser` usando la URL y la clave secreta de `TEST_ENV`, después de `assertLocalTestEnv`. Al final lo borra y vacía su carpeta de Storage. La lógica de `tests/support/users.ts` se reutiliza sacando a un helper sin `process.env` lo que haga falta (`removeFolder`);
    - fixture `page` ya con sesión: login por `/login` (DP-2) y espera a `/`;
    - los manejadores de `dialog`, `pageerror` y del texto «Algo ha fallado» (CA-3);
    - `sembrar(tabla, campos)`, que envuelve `seed()` con las credenciales del usuario y comparte el cliente durante el test;
    - helpers de UI: `sheet(page, título)`, que devuelve el `dialog` abierto con ese nombre, y `alerta(page, texto)`.
  - `tests/e2e/support/fechas.ts` (nuevo): `hoy()`, `dia(n)` y el día de la semana en formato «Lun», reutilizando `src/lib/dates.ts` (es puro: solo importa `APP_TIMEZONE`). Incluye la espera si faltan menos de 60 s para las 00:00 de Madrid (sección 8).
  - `tests/e2e/fixtures/boletin.pdf` (si DP-3 = A): PDF de 1 página con texto, de menos de 5 KB.
  - `tests/e2e/flujos/*.spec.ts`: los archivos de la tabla de la sección 2.
- **Shared:** No aplica. No hay esquemas zod nuevos ni modificados.
- **Tareas propuestas** (8; cada una cabe en una sesión, y la zona de archivos de cada una es exclusiva):

| Tarea | Contenido | Archivos | CA |
|---|---|---|---|
| T1 | Infraestructura: fixtures, fechas, configuración, limpieza de huérfanos y tests de la fixture | `playwright.config.ts`, `tests/e2e/support/{fixtures,fechas}.ts`, `tests/e2e/support/seed.ts` (solo añadir), `tests/support/users.ts` (sacar `removeFolder`), `tests/e2e/flujos/infra.spec.ts` | CA-1, CA-2, CA-3 |
| T2 | Hoy y Ajustes | `tests/e2e/flujos/{hoy,ajustes}.spec.ts`; arreglos en `src/features/{hoy,ajustes}/` y `src/app/(app)/{page.tsx,bandeja,habitos,ajustes}` | CA-4 a CA-8, CA-37 a CA-41 |
| T3 | Estudios: asignatura, plan y subida | `tests/e2e/flujos/estudios.spec.ts`, `tests/e2e/fixtures/boletin.pdf`; arreglos en `src/features/estudios/{actions,queries,logic,plan}.ts`, `components/{fields,topic-item,plan,exams}.tsx` y `src/app/(app)/estudios/{(tabs)/page.tsx,(tabs)/plan,asignatura}` | CA-9 a CA-13, CA-19 |
| T4 | Estudios en directo: flashcards y práctica | `tests/e2e/flujos/estudios-directo.spec.ts`; arreglos en `src/features/estudios/components/{review,practice-live}.tsx` y `src/app/(app)/estudios/{repasar,practica,ejercicio,(tabs)/flashcards}` | CA-14 a CA-18 |
| T5 | Proyectos | `tests/e2e/flujos/proyectos.spec.ts`; arreglos en `src/features/proyectos/` y `src/app/(app)/proyectos/` | CA-20 a CA-24 |
| T6 | Contenido y Gym | `tests/e2e/flujos/{contenido,gym}.spec.ts`; arreglos en `src/features/{contenido,gym}/` y `src/app/(app)/{contenido,gym}/` | CA-25 a CA-30 |
| T7 | Objetivos, Calendario y Avisos | `tests/e2e/flujos/{objetivos,calendario,avisos}.spec.ts`; arreglos en `src/features/{objetivos,calendario,avisos}/` y `src/app/(app)/{objetivos,calendario,avisos}/` | CA-31 a CA-36 |
| T8 | Cierre: arreglos compartidos (`src/lib/`, `src/components/`, p. ej. `use-refresh-on-leave.ts`), backlog, CI y documentación | `src/lib/**`, `src/components/**`, `docs/backlog.md`, `docs/decisiones.md`, `.github/workflows/ci.yml` (solo si hace falta más tiempo), `CLAUDE.md` | CA-42 a CA-45 |

  Dependencias: T1 → (T2 ‖ T3 ‖ T4 ‖ T5 ‖ T6 ‖ T7) → T8. T3 y T4 tocan `src/features/estudios/` en archivos distintos. Si un arreglo necesita un archivo de otra zona, se apunta para T8 y el test se deja en `test.fail()` mientras tanto.

- **Alternativas descartadas:**
  - *Usar el dueño compartido con nombres únicos y comprobar solo filas propias:* deja sin probar justo lo que más se rompe (widgets, contadores, totales y «Entreno en curso»), y obliga a `workers: 1` para lo global. Se mantiene como opción A de DP-1.
  - *Un test gigante por módulo:* un fallo al principio esconde todo lo demás, y no se puede reintentar por partes.
  - *Sembrar todo por SQL y probar solo la lectura:* no prueba los formularios ni las Server Actions desde el navegador, que es lo que falta.
  - *Correr los flujos también en escritorio:* el usuario lo ha descartado (duplica el tiempo de CI y el iPhone es el uso real).
  - *Mockear las Server Actions o la red:* perdería justo el camino real `mutate()` → `updateTag` → `refresh()`.

## 6. Cambios en datos y API

- **Base de datos:** sin cambios. No hay migraciones. Los datos de los tests viven en usuarios desechables que se borran en cascada.
- **API:** sin cambios. No se añade ningún endpoint de test.

## 7. Choques con la app actual

- **Spec 002, DP-5 («dueño y pareja fijos para e2e»):** si se acepta DP-1 = C (o B), los flujos usan usuarios desechables y no los fijos. No contradice lo que ya hay (login, smoke, a11y y CA-60 siguen con los fijos), pero amplía la decisión. Hay que registrarla como decisión nueva (propuesta: D-014, «los e2e de flujos usan un usuario desechable por test, creado con la clave secreta del Supabase local; los fijos solo para login, smoke, a11y y lecturas del dueño»).
- **D-009:** los flujos corren en cada push dentro del job `integracion`. Son unos 21 tests en WebKit, con un coste estimado de +4 a +8 min por ejecución.
- **D-010:** se aplica tal cual. Esta spec reparte los arreglos por zonas (sección 5) para que las tareas paralelas no se pisen.
- **D-011:** la fixture usa `SUPABASE_SECRET_KEY` de `.env.test` (ya está ahí) y vuelve a pasar por `assertLocalTestEnv` antes de crear usuarios.
- **CLAUDE.md, «Carga instantánea»:** los tests dependen de que `mutate()` invalide la etiqueta y refresque. Sembrar con la página abierta y navegar por enlaces enseña datos viejos, y eso es lo esperado, no un fallo (regla 2 de la sección 2).
- **Posibles fallos que ya se ven al leer el código** (según D-010):
  - **`useRefreshOnLeave` y la caché del navegador (probable; lo prueban CA-15, CA-17, CA-18 y CA-29).** `reviewFlashcard`, `answerPracticeItem`, `finishPractice` y `saveSet` usan `refreshRoute: false`, así que no llaman a `updateTag(SCREEN_TAG)`. El hook llama a `router.refresh()` en la limpieza del efecto, cuando la sesión se desmonta: refresca la ruta de destino, pero las otras rutas ya precargadas (Hoy, la barra inferior) pueden seguir con datos de hasta 5 min. Si CA-15, CA-17, CA-18 o CA-29 fallan, el arreglo probable es pequeño y va en T8: invalidar la etiqueta sin repintar en esas cuatro acciones, o refrescar antes de navegar. Si no lo es, va al backlog con `test.fail()` (DP-9).
  - **«Cerrar sesión» cierra todas las sesiones del usuario.** `signOut()` de supabase-js usa `scope: "global"` por defecto, así que cerrar sesión en el ordenador también saca al iPhone. Para los tests es peligroso: con el dueño compartido tumbaría a los demás tests en paralelo. Por eso CA-40 usa un usuario desechable. Si se cambia o no es una decisión de producto (DP-5).
  - **Plurales y textos raros** (pequeño, DP-4): «1 tarjetas» en la baraja (`flashcards/page.tsx`), «1 temas» en la lista de asignaturas, «1 ejercicios» en Gym › Entreno y en el widget de Hoy, «1 respondidos» en `PracticeLive`, y «la última vez hace 0 días» en Gym. Los CA esquivan esos textos salvo «1 respondidos» (CA-16): si DP-4 = A, CA-16 pasa a usar el texto corregido.
  - **La URL del conector en Ajustes** se construye con `x-forwarded-proto ?? "https"`. Detrás de `next start` en local puede salir `https://127.0.0.1:3100/…`, que no funciona. En Vercel está bien. CA-39 no comprueba el esquema. No se arregla salvo que el usuario quiera (sería una línea).
  - **`ActionButton` avisa de los errores con `window.alert`**, y Playwright descarta los diálogos en silencio. Sin la fixture de CA-3, un error de una acción pasaría desapercibido.
  - **`IdeaFields`** guarda las notas en estado de React. Tras guardar, el siguiente «Nueva idea» podría abrirse con las notas anteriores. CA-24 solo crea una idea, así que no lo comprueba. Si sale, es pequeño.
- **Regresiones posibles:** solo por los arreglos de D-010. Cada uno queda cubierto por el CA que lo destapó. `playwright.config.ts` solo añade `testIgnore` y la limpieza: el smoke de la 002 debe seguir igual (CA-1).

## 8. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|-----------|
| WebKit en Windows y en el runner es más lento e inestable con `<dialog>`, `<details>` e inputs de fecha y hora | Media | Medio | `retries: 2` en CI (ya está); esperas por aserción (`expect(...).toHaveText`), nunca `waitForTimeout`; fechas con `fill("YYYY-MM-DD")` y horas con `fill("HH:MM")` |
| La barra inferior fija o el botón + tapan el elemento que hay que pulsar («element intercepts pointer events») | Media | Bajo | El contenido ya tiene `pb-[…+150px]`; se usa `scrollIntoViewIfNeeded` y se pulsa por rol dentro de su sección o sheet |
| Ejecutar un test justo a medianoche de Madrid: el test calcula `hoy` y el servidor, un segundo después, el día siguiente | Baja | Medio | `hoy()` espera si faltan menos de 60 s para las 00:00 de Madrid; además, en CI hay reintentos |
| Se siembra con la página ya abierta y la caché (5 min) enseña la versión vieja: falso fallo | Alta si no se sigue la regla | Medio | Regla 2 de la sección 2 y helper `sembrar()` documentado; la revisión de código lo comprueba |
| Usuarios `e2e-…` huérfanos si se corta la ejecución (Ctrl+C) en local | Media | Bajo | DP-6 (limpieza de los que tengan más de 1 h); en CI la base de datos es nueva en cada ejecución |
| `appUserEmails()` del cron recorre a los usuarios desechables si alguien lanza la integración a la vez que los e2e en local | Baja | Bajo | No se lanzan a la vez (`test:all` va en serie); la integración ya comprueba por usuario, no totales |
| Los flujos destapan más fallos de los previstos (sobre todo con `useRefreshOnLeave`) y la spec crece | Media | Medio | D-010 y DP-9; los grandes van al backlog con `test.fail()` y no bloquean la spec |
| La subida desde el navegador a Storage (`attachUpload`) o la lectura con `after()` + `unpdf` tardan o fallan en CI (CA-19) | Media | Bajo | Esperar con recargas hasta 15 s; si sigue siendo inestable, se pasa CA-19 al backlog (DP-3) |
| `fill()` en `<input type="range">` (notas de la idea, CA-24) no dispara `onChange` de React en WebKit | Baja | Bajo | Si pasa, se mueve con el teclado (`press("End")`) en vez de con `fill` |
| CI sube de unos 12 min a 16–20 min por push | Media | Bajo | `concurrency` ya cancela las ejecuciones viejas; si molesta, se puede pasar a C de DP-2 de la 002 (solo en PR) con una decisión nueva |
| El usuario desechable nuevo no tiene fila en `settings` y algunas pantallas dependen de los valores por defecto (`silencio: true`, `gym: false`) | Baja | Bajo | Es el caso real de un usuario nuevo; CA-37 lo comprueba a propósito |

## 9. Requiere diseño

**no**: no hay pantallas nuevas ni cambios de layout. Solo se añaden tests y, como mucho, arreglos pequeños de texto o de refresco según D-010.

## 10. Puntuación

| | Nota | Justificación |
|---|---|---|
| Valor para el usuario final | 5/10 | No se ve en la app, pero protege lo que usa a diario en el iPhone (captura, plan, repaso, entreno) frente a regresiones de caché y refresco, que son las que más se han visto (commit 9264fd9) |
| Impacto en el objetivo del proyecto | 8/10 | Hace fiable el desarrollo con agentes: cada cambio en una pantalla queda vigilado por un recorrido real en WebKit |
| Urgencia / desbloquea otras | 8/10 | Bloquea a la 001 (orden #2 → #3 → #1, D-007 y D-008) |
| **Importancia** (media) | **7/10** | (5 + 8 + 8) / 3 = 7 |
| **Esfuerzo** (10 = horas, 0 = más de una semana) | **5/10** | De 2 a 3 días: la fixture, 21 recorridos en WebKit, la depuración de esperas y lo que salga de `useRefreshOnLeave` |
| **Prioridad** = (Importancia × 2 + Esfuerzo) / 3 | **6,3** | (7 × 2 + 5) / 3 = 6,33 |

## 11. Decisiones pendientes

| # | Pregunta | Opciones | Recomendación (confianza) | Decisión del usuario |
|---|----------|----------|---------------------------|----------------------|
| DP-1 | ¿Cómo se aíslan los datos entre tests que corren en paralelo? | **A)** El dueño fijo compartido, con nombres únicos y comprobando solo filas propias del test; lo global (widgets, racha, campana, entreno activo, totales) en un archivo con `workers: 1`. Pros: lo que dijo la 002. Contras: casi la mitad de los CA de la sección 3 no se podrían comprobar o serían frágiles, y deja restos en el dueño. **B)** Un usuario desechable por trabajador. Pros: un login por trabajador. Contras: los tests del mismo trabajador comparten estado (un entreno sin terminar o un aviso de otro test cambian los totales). **C)** Un usuario desechable por test. Pros: aislamiento total y totales deterministas. Contras: +1–2 s por test (crear y entrar) y sustituye en parte la DP-5 de la 002 (sección 7) | C (media) | C: un usuario desechable por test |
| DP-2 | ¿Cómo entra en sesión el usuario desechable? | **A)** Por la pantalla `/login`, en la fixture. Pros: el mismo camino que la app y que `auth.setup.ts`; nada frágil. Contras: 1–2 s por test. **B)** Construir las cookies de `@supabase/ssr` a mano con la sesión de `signInWithPassword`. Pros: rápido. Contras: depende del formato interno de las cookies (nombre, trozos, base64), que cambia entre versiones | A (media) | A: por `/login` |
| DP-3 | ¿Entra en esta spec un recorrido de subida de archivo (boletín en un tema, CA-19)? | **A)** Sí, uno. Pros: es el único camino sin cubrir del navegador a Storage (`attachUpload`) y de `after()` + `unpdf`, y es el arranque del método de estudio (boletín → tipos). Contras: el test más lento e inestable. **B)** No; va al backlog | A (media) | A: sí |
| DP-4 | ¿Se arreglan aquí los plurales y textos raros que se ven («1 tarjetas», «1 temas», «1 ejercicios», «1 respondidos», «hace 0 días»)? | **A)** Sí, en las tareas de cada módulo (D-010: es pequeño). **B)** Al backlog. **C)** No se tocan | A (media). Son de una línea cada uno y se ven en el iPhone | A: se arreglan aquí |
| DP-5 | «Cerrar sesión» cierra la sesión en todos los dispositivos (`scope: "global"` por defecto). ¿Se cambia? | **A)** No se toca: es lo que hace hoy y el test usa un usuario desechable. **B)** Se cambia a `scope: "local"` en esta spec (una línea en `login/actions.ts`). **C)** Se apunta en el backlog para decidirlo aparte | C (media). Es comportamiento de producto, no de tests; probablemente quieras B, pero mejor decidirlo con calma | B: cerrar solo la sesión de ese dispositivo (`scope: "local"`) |
| DP-6 | ¿Qué se hace con los usuarios `e2e-…` que queden huérfanos si se corta una ejecución en local? | **A)** El `globalSetup` de e2e borra los `e2e-…@root.test` creados hace más de 1 h. **B)** Nada: `npm run db:reset` cuando moleste | A (media). No toca a otra ejecución en marcha (sus usuarios son recientes) | A: el `globalSetup` borra los de más de 1 h |
| DP-7 | ¿Se pasa axe por las pantallas nuevas que visitan los flujos (ficha de asignatura, repaso, tanda, entreno, vídeo y proyecto)? | **A)** No; se apunta en el backlog. **B)** Sí, fallando solo las `critical`, como en la 002 (DP-3) | A (media). Puede destapar violaciones que agranden la spec; con B se cubriría más por poco coste | A: al backlog |
| DP-8 | ¿Cómo se limitan los flujos al proyecto `movil`? | **A)** Carpeta `tests/e2e/flujos/` y `testIgnore: /flujos\//` en `escritorio`. **B)** Etiqueta `@movil` en cada test y `grep`/`grepInvert` por proyecto. **C)** `test.skip(!isMobile)` en cada archivo | A (alta). Una línea, y no se olvida en los archivos nuevos | A: carpeta `flujos/` y `testIgnore` |
| DP-9 | Si `useRefreshOnLeave` deja pantallas con datos viejos (CA-15, CA-17, CA-18, CA-29), ¿cuenta como «pequeño» según D-010? | **A)** Sí, si el arreglo se limita a `use-refresh-on-leave.ts` y a las cuatro acciones en directo (`refreshRoute: false`), sin cambiar cómo se ven las sesiones; va en T8. **B)** No: siempre al backlog con `test.fail()` | A (media). Es justo el tipo de fallo que esta spec tiene que cazar, y dejarlo abierto deja la 001 sobre una base rota | A |
