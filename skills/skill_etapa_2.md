---
name: escoba-etapa-2-maqueta-visual
description: Revisar y completar la interfaz web ligera en HTML5 semántico, CSS3 puro y JavaScript (ES Modules) sin canvas ni frameworks, conectada al motor de reglas local y compatible con el modo online por WebSocket.
---

# Skill: Implementación de la Etapa 2 (Maqueta Visual Ligera)

## Objetivo
Revisar, completar y validar la interfaz de usuario del tablero de **La Escoba** en la carpeta `client/`, utilizando exclusivamente **HTML5, CSS3 y JavaScript nativo (ES Modules)** sin `<canvas>`, sin librerías externas y sin archivos de imagen pesados.

La interfaz debe funcionar en dos modos sin romper ninguno:
- **Sandbox/local** (1 humano vs CPU) usando `shared/rules.js` para validar ergonomía, selección de cartas y flujo completo de ronda.
- **Online** (salas por WebSocket) consumiendo el estado enviado por el servidor (`STATE_UPDATE`) y enviando intenciones (`JOIN`, `START_GAME`, `PLAY_CARD`, `NEXT_ROUND`).

La UI debe mantenerse desacoplada del transporte: el render se basa en estado; la fuente del estado puede ser local o remota.

## Archivos a Revisar/Completar
1. `client/index.html` (estructura semántica del lobby, tablero, mesa, manos y marcador).
2. `client/css/styles.css` (diseño responsivo, paño verde, cartas españolas renderizadas por CSS/SVG ligero, estados de selección y animaciones).
3. `client/js/render.js` (renderizado del DOM y generación visual de cartas; debe ser orientado a estado).
4. `client/js/main.js` (controlador/orquestación: modo local y modo online, interacción de selección y acciones).
5. `client/js/ws.js` (cliente WebSocket para modo online; revisar compatibilidad con la UI).
6. `client/js/config.js` (configuración de endpoints API/WS local y producción).
7. `client/shared/rules.js` (fuente canónica del motor para el cliente cuando se sirve `/client` como sitio estático).

> Nota de estructura: desde `client/js/` el import del motor es `../shared/rules.js` (resuelve a `client/shared/rules.js`). En la raíz existe `shared/rules.js` como shim para tests/worker.

## Especificación Técnica

### 1. Arquitectura Visual (`client/index.html` y `client/css/styles.css`)
* **Layout del Tablero (CSS Grid / Flexbox):**
  * Diseño de pantalla completa (`100dvh`) sin scroll innecesario, adaptable tanto a escritorio como a móvil.
  * **Zona Superior:** Rivales (sandbox 1v1: 1 oponente; el CSS debe quedar preparado para 1 a 3 oponentes en recuadros uno al lado del otro) con: nombre, indicador de turno activo (recuadro resaltado), rol visible de la ronda (`Mano` / `Pie-repartidor`), contador de cartas capturadas (pozo) y contador de escobas.
>   El pozo es el indicador de bazas ganadas.
  * **Zona Central (Paño de Mesa):** Tapete verde con textura sutil en CSS (`radial-gradient`), mazo restante con contador numérico y área flexible para las cartas boca arriba en la mesa.
  * **Barra Lateral / Superior de Marcador:** Puntaje acumulado de la partida, meta (15 puntos), ronda actual, identificador local de partida (placeholder para futuro código de sala) y botones de acción de sesión (`Siguiente ronda` cuando corresponda, `Salir / Reiniciar`).
  * **Zona Inferior (Jugador Local):** Mano del jugador (hasta 3 cartas desplegadas una al lado de la otra), indicador de cantidad de escobas y pozo propio, botón de acción de jugada (dinámico, ver sección 2) y banner flotante para notificaciones (`¡ESCOBA!`, `Tu turno`, errores de suma, fin de ronda).

* **Diseño de Cartas Españolas (100% CSS + SVG inline ligero):**
  * Aspect ratio clásico de naipe (`aspect-ratio: 2 / 3`, ej. `width: clamp(68px, 11vw, 105px)`).
  * Atributos `data-card-id="7-oros"`, `data-suit="oros"` y `data-rank="7"` para estilizado declarativo.
  * Iconografía minimalista en SVG inline (moneda dorada para *Oros*, cáliz para *Copas*, hoja de espada para *Espadas*, garrote/trébol estilizado para *Bastos*) y distinción visual clara para figuras (`10` Sota, `11` Caballo, `12` Rey) y el valioso **7 de Oros** (borde o destello dorado sutil).
  * **Dorso de carta:** Patrón geométrico con `repeating-linear-gradient` en CSS puro.

### 2. Interacción y Feedback en Tiempo Real (`client/js/main.js` y `render.js`)
* **Mecánica de Selección:**
  1. El jugador hace clic en **1 carta de su mano** (se eleva con `transform: translateY(-14px)` y borde activo).
  2. El jugador hace clic en **0, 1 o varias cartas de la mesa** (alternando selección múltiple).
  3. **Asistente visual de suma:** Mostrar en tiempo real la suma actual (`Suma: 15 ✓` en verde cuando es exacta, o `Suma: 12` en neutro/ámbar si no llega o se pasa). La suma considera la carta de mano seleccionada + cartas de mesa seleccionadas.
  4. **Botón de Acción Dinámico:**
     * Si no hay carta de mano seleccionada: deshabilitado (`Elige una carta`).
     * Si hay carta de mano y 0 cartas de mesa seleccionadas: habilitado como **`Descartar carta`** (la captura es **opcional** aunque exista una suma válida; no forzar captura).
     * Si hay carta de mano y cartas de mesa que suman `15`: habilitado y destacado como **`¡Capturar 15!`** (o **`¡Hacer Escoba!`** si la captura vacía toda la mesa y no es la última jugada de la ronda).
     * Si la suma seleccionada es distinta de `15`: deshabilitado (`La suma debe ser 15`).

* **Modo de Prueba Local (Sin Servidor):**
  * Usar `client/shared/rules.js` (importado como `../shared/rules.js` desde `client/js/`) para ejecutar una partida completa de 1 vs 1 contra un rival automático básico (que captura una combinación válida de 15 si existe o descarta).
  * Usar las funciones del motor: `createDeck`, `shuffleDeck`, `evaluateInitialTable`, `resolveTurn`, `findValidCaptures`, `awardRemainingTableCards`, `calculateRoundScores` (y helpers necesarios).
  * Esto permite probar en VS Code todo el flujo: reparto, escoba de mano, turnos, capturas opcionales, detección de *¡ESCOBA!*, cierre de ronda y modal de resumen de puntos.

* **Modo Online (con servidor ya implementado en Etapa 3):**
  * `main.js` debe poder renderizar el estado recibido por WebSocket (`STATE_UPDATE`) sin reescribir la vista.
  * Las acciones del usuario en modo online se envían como intenciones al servidor (`PLAY_CARD`, `START_GAME`, `NEXT_ROUND`, `JOIN/RECONNECT` según corresponda); la UI no calcula la verdad del juego en ese modo.
  * La UI debe tolerar reconexión/re-sincronización por estado (el servidor es la fuente de verdad).
  * No mostrar nunca cartas privadas de otros jugadores (solo conteos/estado público).

* **Flujo de ronda/partida en sandbox (obligatorio):**
  1. **Inicio de ronda:** barajar mazo, repartir 3 cartas a cada jugador y 4 boca arriba a la mesa. Definir roles: **mano** (juega primero) y **pie** (repartidor). Alternar roles entre rondas.
  2. **Escoba de mano:** evaluar con `evaluateInitialTable(tableCards)`.
     * Si devuelve 1 o 2 escobas, esas cartas se asignan al **pie** (repartidor), se suman sus escobas, la mesa queda vacía y se muestra notificación visual (`¡ESCOBA!` / `¡DOBLE ESCOBA!`). Luego juega la **mano** (con mesa vacía normalmente descartará).
     * Si devuelve 0, la mesa queda como fue repartida y juega la **mano**.
  3. **Turnos:** alternar jugadas usando `resolveTurn(...)`. El estado debe llevar `lastCapturerId` (se actualiza cuando una jugada captura cartas).
  4. **Sin cartas en mano:** cuando ambos jugadores quedan sin cartas y aún queda mazo, repartir 3 cartas a cada uno (sin agregar cartas a la mesa) y continuar.
  5. **Fin de ronda (mazo agotado y manos vacías):** asignar cartas restantes de la mesa al `lastCapturerId` usando `awardRemainingTableCards(...)` (esto **no** genera escoba). Luego calcular puntaje con `calculateRoundScores(...)` y mostrar modal/resumen con desglose (escobas, cartas, oros, 7 de oros, setenta, total de ronda y total acumulado).
  6. **Continuidad:** mostrar `Siguiente ronda` (hasta alcanzar meta, por defecto 15) y `Salir / Reiniciar` disponible en cualquier momento. Si alguien alcanza/supera la meta, mostrar ganador (con desempate por mayor puntaje; si empatan, permitir ronda extra).

* **Contrato de estado sugerido (para desacople local/online):**
  * `render.js` debe depender de un único `gameState` (objeto plano) y no de detalles de red.
  * Forma mínima recomendada:
    * `phase`: `'lobby' | 'playing' | 'round_summary' | 'game_over'` (o equivalente compatible)
    * `targetScore`: número (15 por defecto)
    * `round`: número
    * `deckCount`: número
    * `table`: cartas en mesa
    * `turnPlayerId`: id del jugador en turno
    * `lastCapturerId`: id o `null`
    * `players`: arreglo con `{ id, name, isHuman, isDealer, isHand, handCount, capturedCount, escobasRound, scoreTotal, hand? }` (la `hand` completa solo para el jugador local; para rivales usar `handCount`)
    * `selectedHandCardId`: string o `null`
    * `selectedTableCardIds`: string[]
    * `message`/`lastEvent`: texto o evento para banner/notificaciones
  * En modo online, `main.js` actúa como adaptador entre mensajes WebSocket y `render(gameState)`. En modo local, actúa como adaptador entre motor local y `render(gameState)`.

### 3. Animaciones y Microinteracciones CSS
* Transiciones suaves (`transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease`) al pasar el cursor y seleccionar cartas.
* Animación `@keyframes` de entrada para cartas recién repartidas o tiradas a la mesa.
* Cartel animado temporal (`¡ESCOBA!` / `¡DOBLE ESCOBA!`) con efecto de escala y desvanecimiento cuando un jugador vacía la mesa o cuando ocurre escoba de mano.
* Feedback visual breve al capturar (movimiento/flash hacia el pozo) si es simple de implementar con CSS/JS; opcional pero recomendado.

## Restricciones y Buenas Prácticas
1. **Prohibido `<canvas>` e imágenes externas:** Todo debe renderizarse con nodos DOM estándar y estilos CSS/SVG inline para garantizar carga rápida y accesibilidad por teclado/clic.
2. **Desacoplamiento del transporte:** `render.js` no debe conocer WebSocket ni detalles del Durable Object. Debe recibir estado y pintar. La lógica de red/local vive en `main.js` (y `ws.js`).
3. **No romper el modo online existente:** cualquier ajuste visual debe preservar la compatibilidad con el flujo de salas/WS ya implementado.
4. **Soporte Móvil y Escritorio:** Probar en las DevTools de Chrome/Edge (vista responsive) que las 3 cartas de la mano y hasta 8–10 cartas en la mesa nunca se desborden ni se solapen de forma ilegible.
5. **Reglas desde el motor:** No duplicar reglas en la UI; la UI consulta/usa `shared/rules.js` para validar y resolver jugadas en modo local. En modo online la autoridad es el servidor.
6. **Captura opcional:** la UI nunca debe bloquear un descarte válido solo porque exista una captura posible.
7. **JS/ESM puro:** mantener consistencia con el proyecto (sin TypeScript ni bundler obligatorio para esta etapa).

## Criterios de Aceptación
Antes de dar por terminada la Etapa 2:

### A. Modo local (sandbox)
1. Abrir `client/index.html` con **Live Server** en VS Code **sirviendo desde la raíz del proyecto** (no desde `client/`) para que funcione `import ... from '../shared/rules.js'`.
2. Verificar que se visualizan correctamente los 4 palos, las figuras (`10, 11, 12`) y los dorsos de cartas.
3. Comprobar que el asistente de suma marca `15 ✓` y habilita la captura, y que al vaciar la mesa se dispara la alerta visual de **¡ESCOBA!**.
4. Comprobar que al inicio de ronda funciona la **escoba de mano** cuando corresponde (1 o 2 escobas al pie/repartidor) y que luego juega la mano.
5. Completar una ronda entera contra el bot local hasta ver el resumen de puntos (incluyendo asignación de sobrantes al último capturador) sin errores en la consola del navegador.
6. Verificar que se puede iniciar otra ronda y usar `Salir / Reiniciar` en cualquier momento.

### B. Modo online (regresión mínima)
7. Levantar el worker en local (`wrangler dev`) y conectar el cliente contra `localhost` (config local).
8. Crear una sala, unirse desde una segunda pestaña, iniciar partida y verificar que ambos clientes reciben `STATE_UPDATE` y renderizan el mismo estado público.
9. Jugar una captura y un descarte válidos en online; verificar que el turno cambia y que no se exponen cartas privadas del rival (solo `handCount`).
10. Verificar reconexión/refresh básico: al recargar una pestaña, el jugador recupera su asiento/estado visible sin romper la sala.

### C. Calidad general
11. No hay errores en consola en los flujos probados.
12. La UI sigue siendo responsive en móvil/escritorio y no usa canvas, frameworks ni imágenes externas pesadas.
