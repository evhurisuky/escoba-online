---
name: escoba-etapa-3-servidor-websockets
description: Implementar el backend multijugador en Cloudflare Workers con Durable Objects y WebSockets nativos (Hibernation API) para gestionar salas online de La Escoba en el plan gratuito.
---

# Skill: Implementación de la Etapa 3 (Servidor de Salas y WebSockets)

## Objetivo
Construir el servidor multijugador autoritativo en `worker/` utilizando **Cloudflare Workers** y **Durable Objects** con **WebSockets** (Hibernation API), reutilizando directamente el motor de reglas puro de la Etapa 1 (`shared/rules.js`) y conectándolo al cliente de la Etapa 2 (`client/`).

Todo debe poder ejecutarse y probarse localmente en **VS Code** mediante `npx wrangler dev` antes de hacer cualquier despliegue a Cloudflare.

## Archivos a Generar

1. `worker/wrangler.toml` (configuración del Worker, ES Modules y binding del Durable Object `GAME_ROOM`).
2. `worker/src/index.js` (entrypoint HTTP/WebSocket del Worker: enrutamiento por código de sala, creación de salas y CORS).
3. `worker/src/gameRoom.js` (clase Durable Object `GameRoom` con WebSockets hibernables, máquina de estados de la partida, persistencia en storage y filtrado de vistas por jugador).
4. `client/js/ws.js` (cliente WebSocket ligero, envío de acciones y reconexión simple por recarga/token).
5. Actualización de `client/js/main.js` (soporte para elegir entre **Modo Local vs CPU** y **Sala Online**, más lobby de crear/unirse a sala).
6. Actualización menor de `client/index.html` / `client/css/styles.css` solo si hace falta para el lobby online (no reescribir la vista del tablero).

## Especificación Técnica

### 1. Configuración de Cloudflare (`worker/wrangler.toml`)
* Usar `compatibility_date` reciente y `main = "src/index.js"`.
* Definir el binding de Durable Object:
  * `name = "GAME_ROOM"`
  * `class_name = "GameRoom"`
* Incluir sección `[[migrations]]` con `tag = "v1"` y `new_sqlite_classes = ["GameRoom"]` (compatible con el plan gratuito actual de Cloudflare Durable Objects).
* Permitir importar `../../shared/rules.js` desde el Worker (Wrangler empaqueta ES Modules). Validar que la ruta real funcione con la estructura del proyecto.
* Documentar ejecución local: `cd worker && npx wrangler dev` (o script equivalente). Si se agrega `wrangler` como dependencia, hacerlo en `worker/package.json` o en la raíz según convenga, pero mantener el proyecto liviano.

### 2. Enrutamiento del Worker (`worker/src/index.js`)
* **`POST /api/rooms`:** Genera un código de sala aleatorio de 4 letras mayúsculas sin ambigüedad (ej. `ABCD`, excluyendo `O`, `I`; opcionalmente también `0`, `1`), obtiene el stub del Durable Object con `env.GAME_ROOM.idFromName(roomCode)` e inicializa/retorna `{ roomCode }`.
* **`GET /api/rooms/:roomCode`:** (opcional, útil para debug) devuelve disponibilidad/estado básico.
* **`GET /ws/:roomCode`:** Verifica que la petición tenga cabecera `Upgrade: websocket`, valida el formato de `roomCode` (4 letras), obtiene el Durable Object correspondiente (`idFromName(roomCode.toUpperCase())`) y reenvía la petición con `stub.fetch(request)`.
* **CORS:** Responder correctamente a peticiones `OPTIONS` y añadir `Access-Control-Allow-Origin: *` en rutas HTTP para facilitar pruebas entre *Live Server* y `wrangler dev` (localhost). En producción se puede restringir.

### 3. Durable Object Autorizado (`worker/src/gameRoom.js`)
* **WebSocket Hibernation API:**
  * Usar `this.ctx.acceptWebSocket(server)`.
  * Implementar `webSocketMessage(ws, message)`, `webSocketClose(ws, code, reason, wasClean)` y `webSocketError(ws, error)`.
  * Asociar metadatos por socket mediante `ws.serializeAttachment({ playerId, playerToken, roomCode })` para sobrevivir a la hibernación.
* **Persistencia (importante por hibernación):** el estado del juego debe persistirse en `this.ctx.storage` (p. ej. clave `state`) en cada cambio real y cargarse al despertar (`this.ctx.blockConcurrencyWhile` en constructor o carga lazy antes de manejar mensajes). No depender solo de memoria en RAM.
* **Estado de la Sala (`state`):**
  * `roomCode`: string
  * `phase`: `'lobby' | 'playing' | 'round_summary' | 'game_over'` (alineado con el cliente)
  * `targetScore`: `15` o `21` (configurable por anfitrión antes de iniciar)
  * `round`: número
  * `players`: arreglo ordenado de asientos `{ id, name, token, connected, hand, capturedCards, escobasRound, scoreTotal }` (mín. 2, máx. 4).
  * `deck`: cartas restantes.
  * `table`: cartas boca arriba en la mesa.
  * `dealerIndex`: índice del repartidor (pie) de la ronda actual.
  * `turnPlayerId`: id del jugador en turno.
  * `lastCapturerId`: id del último jugador que capturó cartas en la ronda (null al inicio).
  * `lastEvent`: evento para UI (`{ type: 'ESCOBA'|'ESCOBA_DE_MANO'|'CAPTURA'|'DESCARTE'|'REDONDAS'|'FIN_RONDA', playerId?, playerName?, count? }` o null).
  * `roundSummary`: resumen de última ronda (puntajes calculados) o null.
* **Roles/turnos (2–4 jugadores):**
  * `players[0]` es el anfitrión (puede iniciar partida), pero eso no define quién empieza la ronda.
  * `dealerIndex` rota en cada ronda (ronda 1: último asiento o el definido por creación; mantener determinista).
  * **Mano** = jugador que inicia la ronda = siguiente al `dealerIndex` en orden circular.
  * **Pie** = repartidor (`dealerIndex`), último en jugar en la vuelta.
  * En 3–4 jugadores, la escoba de mano también la recibe el **pie/repartidor** (confirmado).

### 4. Reglas de Juego en el Servidor (obligatorio, reutilizar motor)

Usar funciones de `shared/rules.js`: `createDeck`, `shuffleDeck`, `evaluateInitialTable`, `resolveTurn`, `findValidCaptures` (si se necesita ayuda/bot futuro), `awardRemainingTableCards`, `calculateRoundScores`.

* **Inicio de ronda (`startRound`):**
  1. Barajar mazo nuevo, limpiar manos/capturas de ronda (`capturedCards`, `escobasRound`) y mesa.
  2. Repartir 3 cartas a cada jugador y 4 a la mesa.
  3. Evaluar escoba de mano con `evaluateInitialTable(table)`.
     * Si `escobas > 0`: asignar `capturedCards` iniciales al **pie/repartidor** (`players[dealerIndex]`), sumar `escobasRound += escobas`, dejar `table = []`, setear `lastEvent` (`ESCOBA_DE_MANO`, count 1 o 2). `lastCapturerId` permanece `null` (evento especial de reparto; la primera captura real lo setea).
     * Si `escobas === 0`: mesa queda repartida.
  4. `turnPlayerId` = mano (siguiente al dealer).
  5. `phase = 'playing'`.
* **Jugada (`PLAY_CARD`):**
  1. Validar identidad desde attachment, estado `playing`, y que sea el turno del jugador.
  2. Calcular `isLastPlayOfRound` (será la última jugada de la ronda: después de aplicar, no quedarán cartas en manos y el mazo está vacío).
  3. Resolver con `resolveTurn({ hand, table, playedCardId, selectedTableCardIds, isLastPlayOfRound })`.
  4. Aplicar resultado al estado: mano/mesa/capturas; si hubo captura actualizar `lastCapturerId`; si `isEscoba` sumar `escobasRound`.
  5. Si todos quedaron sin cartas y queda mazo: repartir 3 cartas a cada jugador (en orden de asientos, empezando por mano o por orden definido; mantener consistente) sin tocar la mesa.
  6. Si la ronda terminó (manos vacías y mazo vacío): cerrar ronda.
  7. Si no terminó: avanzar `turnPlayerId` al siguiente jugador en orden circular.
* **Cierre de ronda:**
  1. Si quedan cartas en mesa y hay `lastCapturerId`, asignarlas con `awardRemainingTableCards(...)` (sin escoba).
  2. Caso defensivo (raro, sin capturas en toda la ronda): asignar sobrantes a la **mano** de la ronda de forma determinista y registrar en `lastEvent`/log interno.
  3. Calcular puntaje con `calculateRoundScores(...)` para los jugadores de la ronda.
  4. Sumar `scoreTotal += roundScore.total` por jugador; guardar `roundSummary`.
  5. Si alguien alcanza/supera `targetScore`:
     * si hay un único líder en puntos => `phase = 'game_over'`;
     * si hay empate en la cima => `phase = 'round_summary'` y permitir ronda extra.
  6. Si nadie alcanzó meta => `phase = 'round_summary'`.
* **Siguiente ronda (`NEXT_ROUND`):** solo válido en `round_summary`. Rotar `dealerIndex`, incrementar `round`, ejecutar `startRound()`.

### 5. Protocolo de Mensajes WebSocket (JSON)

#### Mensajes Cliente -> Servidor
* `{ type: "JOIN", name: "Ana", playerToken?: "..." }`: Une al jugador a la sala (o reconecta si `playerToken` coincide con un asiento existente). Rechazar si sala llena y no es reconexión.
* `{ type: "START_GAME", targetScore?: 15 }`: Solo anfitrión (`players[0]`), solo en `lobby`, con 2 a 4 jugadores.
* `{ type: "PLAY_CARD", cardId: "7-oros", selectedTableCardIds: ["5-copas", "3-espadas"] }`: jugar carta.
* `{ type: "NEXT_ROUND" }`: iniciar siguiente ronda cuando `phase === 'round_summary'`.
* `{ type: "LEAVE" }`: salida voluntaria (opcional; cerrar socket también cuenta).

#### Mensajes Servidor -> Cliente
* `{ type: "WELCOME", playerId, playerToken, roomCode }`: confirmación privada al conectarse/reconectarse.
* `{ type: "STATE_UPDATE", state }`: enviado individualmente a cada socket conectado con **información filtrada**:
  * `phase`, `roomCode`, `targetScore`, `round`, `deckCount`, `table`, `turnPlayerId`, `lastCapturerId`, `lastEvent`, `roundSummary`.
  * `myId`: id del receptor.
  * `myHand`: cartas completas del receptor.
  * `players`: para cada jugador exponer `{ id, name, connected, isDealer, isHand, handCount, capturedCount, escobasRound, scoreTotal }` (**nunca** `hand` ni cartas de otros).
  * La forma debe ser fácil de adaptar al `gameState` que ya consume `render.js` (en el cliente se puede mapear `myHand` -> `hand` del jugador local y marcar `isHuman`).
* `{ type: "ERROR", message: "..." }`: solo al emisor de la acción inválida.

### 6. Cliente WebSocket y Lobby (`client/js/ws.js` y `main.js`)
* Crear/actualizar pantalla inicial (Lobby) superpuesta al tablero con 3 opciones claras:
  1. **Jugar Solo (vs CPU)** (mantiene el modo offline de la Etapa 2).
  2. **Crear Sala Online** (ingresar apodo -> `POST /api/rooms` -> conectar WS).
  3. **Unirse a Sala** (ingresar apodo + código de 4 letras -> conectar WS).
* Configurar URL base de API/WS para local (`http://localhost:8787` / `ws://localhost:8787`) con fallback razonable (constante/config en `ws.js` o derivada de `location` cuando se despliegue junto al worker).
* Guardar `playerToken` y `roomCode` y `playerName` en `sessionStorage` para reconexión al recargar la pestaña (alcance mínimo de reconexión en esta etapa).
* Al recibir `STATE_UPDATE`, adaptar el payload al `gameState` de `render.js` (poner `isHuman: true` al jugador `myId`, inyectar `myHand` como `hand` local, conservar selección local cuando siga siendo válida).
* Mostrar lista de jugadores conectados en sala de espera con botón **"Iniciar Partida"** habilitado solo para anfitrión cuando haya `>= 2` jugadores.
* El botón `Salir / Reiniciar` en modo online debe salir de la sala (cerrar WS / enviar `LEAVE`) y volver al lobby local. No implementar reemplazo de asientos ni reconexión avanzada en esta etapa.

## Restricciones y Buenas Prácticas (Optimización Plan Gratuito)
1. **Cero mensajes innecesarios:** Emitir `STATE_UPDATE` solo cuando ocurre un cambio real (unión, salida, inicio, jugada, redeal, fin de ronda). No usar polling ni heartbeats agresivos.
2. **Validación estricta de turno e identidad:** Nunca confiar en `playerId` enviado por payload para acciones; obtener identidad desde `ws.deserializeAttachment()`.
3. **Persistencia por hibernación:** Guardar estado en `ctx.storage` en cada cambio; cargarlo antes de procesar mensajes/eventos. Manejar `webSocketError`.
4. **Limpieza de salas:** Si todos los jugadores se desconectan, programar `this.ctx.storage.setAlarm(Date.now() + 15 * 60 * 1000)` para limpiar storage/estado huérfano. Si alguien se reconecta antes, cancelar la alarma. No borrar salas activas.
5. **Payload mínimo y seguro:** nunca enviar cartas de mano de otros jugadores.

## Criterios de Aceptación (Pruebas Locales en VS Code)
Antes de dar por terminada la Etapa 3:
1. Levantar el backend en una terminal de VS Code con `cd worker && npx wrangler dev`.
2. Levantar el frontend con **Live Server** desde la **raíz del proyecto** (para que sigan funcionando imports ESM).
3. Abrir **2 pestañas** (una normal y otra de incógnito para `sessionStorage` independiente):
   * Pestaña 1 crea una sala y entra como "Jugador 1".
   * Pestaña 2 se une con el código como "Jugador 2".
4. Verificar en DevTools (Network -> WS) que cada jugador recibe **solo sus propias cartas** en `myHand` y `handCount` para el rival.
5. Jugar turnos alternados y comprobar:
   * el servidor rechaza jugar fuera de turno / jugada inválida;
   * funciona **escoba normal** y (si se da el caso) **escoba de mano** al repartir;
   * al vaciar manos con mazo restante se reparten 3 cartas;
   * al final de ronda las sobrantes van al último capturador y aparece el resumen;
   * al recargar una pestaña el jugador recupera su asiento/estado (reconexión por token).
6. Probar `Salir / Reiniciar` en modo online y verificar que vuelve al lobby sin romper la sala localmente.
