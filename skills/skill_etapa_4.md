---
name: escoba-etapa-4-pulido-despliegue
description: Agregar animaciones CSS ligeras, tolerancia a desconexiones con reconexión automática, limpieza automática de Durable Objects (alarmas) y despliegue gratuito en Cloudflare Workers + Pages.
---

# Skill: Implementación de la Etapa 4 (Animaciones, Reconexión y Despliegue)

## Objetivo
Llevar el prototipo funcional de **La Escoba Online** a un estado listo para producción en el **plan gratuito de Cloudflare**, añadiendo feedback visual fluido con CSS puro, recuperación ante recargas/cortes de red, gestión eficiente de cuota mediante alarmas en Durable Objects y publicación online desde VS Code.

## Contexto (ya implementado en Etapa 3, no rehacer)
- El servidor ya genera `playerToken` en `JOIN`, lo devuelve en `WELCOME` y reasocia asiento por token.
- El cliente ya guarda `roomCode`, `playerToken` y nombre en `sessionStorage` y reconecta al recargar enviando `JOIN` con `playerToken`.
- El estado ya expone `connected` por jugador y se persiste en `this.ctx.storage`.
- Ya existe `alarm()` y limpieza cuando todos se desconectan (hoy 15 min). Esta etapa **completa/endurece** ese comportamiento.

## Archivos a Modificar / Generar
1. `client/css/styles.css` (keyframes para reparto, captura, banner de Escoba y estados de conexión).
2. `client/js/ws.js` (reconexión automática con backoff exponencial en cortes no manuales; reenvío de `JOIN` con `playerToken`).
3. `client/js/render.js` (disparadores de animaciones por eventos de turno y estado visual de conexión).
4. `client/js/main.js` (preservar/coordinar reconexión, estado de conexión en UI y eventos visuales).
5. `worker/src/gameRoom.js` (ajustes de reconexión tolerante, refresco de alarma de inactividad y limpieza segura).
6. `client/js/config.js` (detección automática de entorno local vs producción y URL del Worker de Escoba).
7. Ajustes de import/ruta para despliegue estático de `shared/rules.js` (ver sección 4).

## Especificación Técnica

### 1. Animaciones Ligeras en CSS (`client/css/styles.css` y `render.js`)
Sin utilizar `<canvas>` ni librerías externas, implementar animaciones GPU-accelerated (`transform` y `opacity`):
* **Reparto/entrada de carta (`@keyframes card-deal`):** entrada suave (`translateY(-18px) scale(0.96)` a estado final). Aplicar a cartas nuevas/repartidas cuando sea simple detectarlo.
* **Captura de cartas (`@keyframes card-capture`):** breve destello dorado (`box-shadow` y escala `1.04`) antes/de forma compatible con la actualización de estado.
* **Banner "¡ESCOBA!" (`@keyframes escoba-pop`):** overlay centrado no bloqueante (`pointer-events: none`) con aparición elástica y desaparición ~`1.6s` cuando el evento corresponda (`ESCOBA` / `ESCOBA_DE_MANO`).
* **Indicador de turno activo:** pulso sutil (`@keyframes turn-pulse`) en el panel/jugador activo.
* **Estado de conexión:** punto/indicador verde-gris por jugador usando `connected` del estado (sin animación costosa).
* **Opcional (mejora, no bloqueante):** arrastrar carta para descartar en móvil/desktop. Mantener el flujo por clic como principal para no romper accesibilidad.

### 2. Reconexión Tolerante a Fallos (`worker/src/gameRoom.js` y `client/js/ws.js`)
* **Token de sesión (ya existe):**
  * Al unirse por primera vez (`JOIN`), el Durable Object genera `playerToken` (UUID) y lo devuelve en `WELCOME`.
  * El cliente guarda `{ roomCode, playerToken, playerName }` en `sessionStorage`.
* **Reconexión automática:**
  * Mantener el contrato actual: reconectar enviando `{ type: "JOIN", name, playerToken }`.
  * Si el WebSocket se cierra por error/corte de red (cierre no manual), `ws.js` debe reintentar automáticamente con backoff exponencial (`1s`, `2s`, `4s`, `8s`, tope `10s`) mientras haya sesión guardada.
  * Al volver a conectar, el servidor reasocia el nuevo `WebSocket` al asiento existente sin reiniciar la partida ni revelar manos ajenas.
  * No reenviar jugadas automáticamente; el cliente se resincroniza con el `STATE_UPDATE` del servidor.
* **Mensajes/estado:**
  * Mantener `WELCOME` y `STATE_UPDATE` como fuente de verdad.
  * (Opcional) aceptar `RECONNECT` como alias de `JOIN` en el servidor por compatibilidad, pero no duplicar lógica.

### 3. Optimización de Cuota Gratuita de Cloudflare (`alarm()`)
Para evitar consumo innecesario de duración o almacenamiento en Durable Objects:
* Usar **`this.ctx.storage`** (no `this.state.storage`).
* Programar/refrescar alarma de inactividad: `await this.ctx.storage.setAlarm(Date.now() + 30 * 60 * 1000)` (30 minutos) cuando corresponda.
* Refrescar la alarma en actividad real (join/jugada/inicio de ronda) para evitar borrar salas activas.
* Si todos los sockets se desconectan, programar alarma de limpieza; si alguien se reconecta, cancelar la alarma (`deleteAlarm()`).
* Implementar/ajustar `async alarm()`: solo borrar si **no hay sockets conectados** (`this.ctx.getWebSockets()` sin jugadores activos). En ese caso cerrar sockets remanentes y limpiar storage (`await this.ctx.storage.deleteAll()`).

### 4. Configuración de Entorno y Despliegue Gratuito

#### 4.1 URL del servidor (`client/js/config.js`)
Centralizar la configuración en `client/js/config.js` y hacer que `client/js/ws.js` la importe (sin URLs duplicadas).

```javascript
const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_BASE_URL = isLocal
  ? 'http://localhost:8787'
  : 'https://<NOMBRE-WORKER-ESCOBA>.evhurisuky.workers.dev';

export const WS_BASE_URL = isLocal
  ? 'ws://localhost:8787'
  : 'wss://<NOMBRE-WORKER-ESCOBA>.evhurisuky.workers.dev';
```

Notas:
- Reemplazar `<NOMBRE-WORKER-ESCOBA>` por el nombre real del worker de Escoba (ej. `escoba-online`).
- **No hay conflicto** con otros workers del mismo subdominio de cuenta (ej. `chinchon-online.evhurisuky.workers.dev` puede coexistir con `escoba-online.evhurisuky.workers.dev`).
- Alinear `worker/wrangler.toml` (`name = ...`) con ese mismo nombre.

#### 4.2 Rutas de `shared/rules.js` para publicación estática
Problema: `client/js/main.js` importa hoy `../../shared/rules.js`, lo cual funciona sirviendo desde la raíz pero **rompe** si se publica solo `client/` en Pages.

Solución concreta (recomendada para esta etapa):
1. Usar una copia canónica dentro de `client/`: `client/shared/rules.js`.
2. Actualizar imports del cliente a `../shared/rules.js` (desde `client/js/`).
3. Actualizar imports del worker y tests a la nueva ubicación canónica:
   - worker: `../../client/shared/rules.js`
   - tests: `../client/shared/rules.js` (o mantener una sola fuente y evitar duplicados)
4. Eliminar/evitar duplicar la lógica en dos archivos distintos. Si se mantiene `shared/rules.js` en raíz, debe quedar como copia sincronizada por script/manual (preferir una sola fuente canónica).

#### 4.3 Despliegue del Backend (Worker + Durable Object)
Ejecutar en la terminal de VS Code dentro de `worker/`:

```bash
npx wrangler login
npx wrangler dev      # prueba local
npx wrangler deploy    # despliegue
```

#### 4.4 Despliegue del Frontend Estático (Cloudflare Pages)
Publicar la carpeta `client/` (que debe contener también `client/shared/rules.js`):

```bash
npx wrangler pages deploy ./client --project-name=escoba-online
```

(O conectar el repo a Cloudflare Pages con directorio de salida `client`).

## Criterios de Aceptación
Antes de dar por finalizado el proyecto:
1. **Reconexión:** en local (`wrangler dev`), iniciar una partida de 2 jugadores, pulsar `F5` en una pestaña y comprobar que recupera su mano, turno y puntaje. Simular corte breve de red y verificar reintento automático.
2. **Seguridad de estado:** el rival nunca recibe cartas de la mano ajena tras reconexión.
3. **Animaciones:** reparto/captura/banner `¡ESCOBA!` se ven fluidos (desktop/móvil) y no bloquean clics.
4. **Limpieza DO:** con todos desconectados, la alarma programa limpieza; si un jugador vuelve antes del timeout, la sala sigue viva.
5. **Producción:** abrir la URL pública de Pages en dos dispositivos (PC y teléfono) y completar una partida online sin errores, usando el worker de Escoba (nombre/URL propios, sin conflicto con otros workers del mismo subdominio).
