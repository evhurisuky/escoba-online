# Reglas y Arquitectura del Proyecto: La Escoba Online

Este documento define las reglas de negocio del juego, las decisiones técnicas (stack ligero sin `<canvas>`) y las etapas de desarrollo local en **VS Code** antes de desplegar en **Cloudflare**.

---

## 1. Stack Tecnológico y Restricciones

* **Lenguaje:** **JavaScript (ES Modules)** compartido entre frontend y backend. El código debe ser claro y fácil de mantener (JSDoc cuando aporte claridad). *(Nota: se prioriza JS para mantener un flujo simple sin build de TypeScript.)*
* **Frontend:** HTML5 semántico, CSS3 moderno (Grid/Flexbox) y JavaScript Vanilla (ES Modules).
* **Prohibido:** Frameworks pesados (React, Vue, Angular, etc.), librerías de UI y motores gráficos o `<canvas>` (nada de Phaser, PixiJS, etc.). Toda la interfaz y las cartas deben ser elementos **DOM ligeros** estilizados con CSS.
* **Backend (Modo Online):** Cloudflare Workers con **Durable Objects** y **WebSockets hibernables**, operando estrictamente dentro de los límites de la capa gratuita (**Free Tier**) de Cloudflare.
* **Entorno Local:** Desarrollo y pruebas integradas en **Visual Studio Code** con servidor estático para `client/` y `wrangler` para el worker.

---

## 2. Reglas Oficiales del Juego (La Escoba de 15)

### 2.1. La Baraja y Valores
Se utiliza la **baraja española de 40 cartas** (sin 8, 9 ni comodines).
* **Palos:** Oros, Copas, Espadas y Bastos.
* **Valores numéricos para sumar 15:**
  * As (1) = **1**
  * 2 al 7 = **su valor nominal** (2, 3, 4, 5, 6, 7)
  * Sota (10) = **8**
  * Caballo (11) = **9**
  * Rey (12) = **10**

### 2.2. Preparación y Reparto
* Jugadores admitidos por sala: **2 a 4 jugadores** (modo individual; opcionalmente parejas 2v2 en futuras versiones).
* **Inicio de mano:** Se reparten **3 cartas** ocultas a cada jugador y se colocan **4 cartas boca arriba** en el centro de la mesa.
  * *Regla de escoba de mano (opcional configurable):* Si al repartir las 4 cartas iniciales de la mesa estas suman exactamente 15 (o dos grupos de 15), el repartidor (pie) hace escoba automáticamente antes de empezar.
* **Repartos sucesivos:** Cuando todos los jugadores se quedan sin cartas en la mano, el repartidor vuelve a dar **3 cartas** a cada uno (sin agregar cartas nuevas a la mesa) hasta agotar el mazo de 40 cartas.

### 2.3. Mecánica del Turno
En su turno, el jugador debe jugar **1 carta** de su mano:
1. **Capturar (Levantar):** Si la carta jugada junto con una o más cartas de la mesa suma exactamente **15**, el jugador recoge todas esas cartas y las guarda en su pozo de bazas ganadas.
   * *Nota:* Si existen varias combinaciones posibles que sumen 15, el jugador elige cuál capturar.
2. **Descartar (Tirar):** Si no puede (o decide no) sumar 15, la carta jugada queda boca arriba en la mesa.
3. **Hacer "Escoba":** Si al capturar cartas el jugador deja la mesa completamente vacía, anota **1 punto extra (Escoba)**. *(Excepción: la última jugada de toda la ronda cuando ya no quedan cartas en el mazo no cuenta como escoba).*
4. **Fin de la ronda:** Al jugarse la última carta del último reparto, las cartas que queden sobre la mesa pasan al pozo del **último jugador que haya realizado una captura**. *(Esas cartas no cuentan como escoba, excepción mencionada en el punto anterior).*

### 2.4. Conteo de Puntos (Fin de Ronda)
Al terminar el mazo se cuentan los siguientes puntos:
* **Escobas:** **1 punto** por cada escoba realizada durante la ronda.
* **Cartas (Mayoría):** **1 punto** para el jugador que tenga más de 20 cartas en su pozo (1 vs 1). (En caso de empate, no se otorgan puntos, nadie suma).
> Para una partida de 3 jugadores el jugador que tenga más de 13 cartas, para una partida de 4 jugadores el jugador que tenga más de 10 cartas. (En caso de empate, no se otorgan puntos, nadie suma).
* **Oros (Mayoría):** **1 punto** para el jugador que tenga más cartas del palo *Oros* (más de 5). (En caso de empate, no se otorgan puntos, nadie suma).
* **Siete de Oros ("Siete de Velo"):** **1 punto** para quien haya capturado el **7 de Oros**.
* **Setenta (Mayoría de Sietes):** **1 punto** para el jugador que tenga más cartas de valor **7** (si hay empate en sietes, se desempata por cantidad de **6**). *(Si persiste el empate se continua hasta desempatar contando la cantidad de 5, 4, 3, 2 y 1; hasta desempatar, de no haber desempate no se otorgan puntos).*

### 2.5. Condición de Victoria
* Gana la partida el primer jugador que alcance o supere los **15 puntos** al finalizar una ronda. Si dos jugadores superan la meta en la misma ronda, gana el de mayor puntaje; si persiste el empate, se juega una ronda de desempate. Si empatan en la ronda, se juega otra ronda y así hasta desempatar.
> Debe existir la posibilidad de salir de la partida en cualquier momento, en caso de que siga el empate y no se quiera jugar más.

---

## 3. Reglas de Arquitectura y Seguridad (Multijugador)

1. **Autoridad del Servidor:** El Durable Object es la única fuente de verdad. El cliente nunca baraja ni valida sumas; solo envía intenciones (`PLAY_CARD`).
2. **Privacidad de Estado:** El servidor nunca envía las cartas de un jugador al WebSocket de otro jugador; solo envía el conteo de cartas restantes en mano (`handCount`).
3. **Reconexión Tolerante:** Cada jugador recibe un `playerToken` almacenado en `sessionStorage` para recuperar su asiento si refresca el navegador.
4. **Identificadores Únicos de Carta:** Formato `<valor>-<palo>` (ej. `7-oros`, `10-espadas`, `1-copas`) para facilitar el mapeo directo con clases CSS y sprites/estilos.
5. **Fuente canónica de reglas:** La lógica pura vive en `client/shared/rules.js` (módulo ESM sin DOM, importable por el navegador al servir `/client`). `shared/rules.js` en la raíz actúa como shim para que tests y worker importen desde una ruta estable.

---

## 4. Etapas de Desarrollo

### Etapa 1: Motor de Reglas y Pruebas Unitarias (`shared/rules.js`)
* [x] Definir la estructura de la baraja española (40 cartas) y función de barajado (Fisher-Yates).
* [x] Implementar la validación de jugadas (verificar que `cartaJugada + cartasSeleccionadasMesa === 15`).
* [x] Implementar detección de *Escoba*, asignación de cartas sobrantes al cierre de ronda y cálculo de puntaje final.
* [x] Crear suite de pruebas en `tests/rules.test.js` ejecutada con `node --test`.

### Etapa 2: Maqueta Visual Ligera (`client/`)
* [x] Diseñar el tablero en HTML/CSS (mesa central, mano del jugador en la parte inferior, estado de los rivales en la parte superior, marcadores, mazo oculto y pozo visible para todos los jugadores).
* [x] Crear el diseño de las cartas únicamente con CSS y caracteres/SVG ligeros (sin imágenes pesadas ni `<canvas>`).
* [x] Permitir selección interactiva de 1 carta de la mano y múltiples cartas de la mesa resaltando visualmente cuando la suma llega a `15`.

### Etapa 3: Servidor de Salas y WebSockets (`worker/`)
* [x] Configurar `wrangler.toml` con el binding del Durable Object `GAME_ROOM`.
* [x] Implementar la gestión de salas en `gameRoom.js` (crear sala con código de 4 letras, unirse, iniciar partida).
* [x] Implementar el flujo de mensajes WebSocket (`JOIN`, `START_GAME`, `PLAY_CARD`, `STATE_UPDATE`, `ERROR`).
* [ ] Probar partida completa en local con `wrangler dev` + servidor estático del cliente usando 2 a 4 pestañas en VS Code.

### Etapa 4: Animaciones, Reconexión y Despliegue
* [ ] Agregar transiciones CSS para reparto, captura hacia el pozo y banner animado de *"¡ESCOBA!"*.
* [ ] Implementar manejo de desconexiones, reconexión por token y cierre automático de salas inactivas (para cuidar la cuota gratuita de Durable Objects).
* [ ] Desplegar Worker en Cloudflare y frontend en Cloudflare Pages.
