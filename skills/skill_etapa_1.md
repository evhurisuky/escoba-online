---
name: escoba-etapa-1-reglas
description: Implementar y validar el motor de reglas puro en JavaScript (ES Modules) y las pruebas unitarias para el juego de cartas La Escoba de 15, sin dependencias externas.
---

# Skill: Implementación de la Etapa 1 (Motor de Reglas de La Escoba)

## Objetivo

Construir el núcleo lógico del juego en `shared/rules.js` y su batería de pruebas en `tests/rules.test.js` utilizando exclusivamente **JavaScript (ES Modules)** y el runner nativo de Node (`node --test`).

Este módulo debe ser **100% puro e isomórfico** (sin acceso a `window`, `document` ni APIs específicas de Cloudflare) para poder importarse tanto en el frontend, como en el Durable Object y en los tests locales de VS Code.

---

## Archivos a Generar

1. `package.json` (en la raíz del proyecto, configurado con `"type": "module"`).
2. `shared/rules.js` (funciones puras del dominio del juego).
3. `tests/rules.test.js` (pruebas unitarias exhaustivas).

---

## Especificación Técnica de `shared/rules.js`

### 1. Modelo de Datos de Cartas

Cada carta debe representarse como un objeto plano inmutable:

```js
// Ejemplo de carta
{
  id: '7-oros',   // formato '<rank>-<suit>'
  suit: 'oros',   // 'oros' | 'copas' | 'espadas' | 'bastos'
  rank: 7,        // 1,2,3,4,5,6,7,10,11,12
  value: 7        // valor para sumar 15 (Sota=8, Caballo=9, Rey=10)
}
```

Notas:
- `suit` permitido: `oros`, `copas`, `espadas`, `bastos`.
- `rank` permitido: `1,2,3,4,5,6,7,10,11,12` (sin 8 ni 9).
- `value` permitido: `1..10` (Sota=8, Caballo=9, Rey=10).
- `id` debe seguir exactamente el formato `<rank>-<suit>` (ej. `1-copas`, `10-espadas`, `7-oros`).

### 2. Constantes y Funciones Obligatorias a Exportar

* `SUITS`: `['oros', 'copas', 'espadas', 'bastos']`
* `RANKS`: `[1, 2, 3, 4, 5, 6, 7, 10, 11, 12]`
* `getCardValue(rank)`: Devuelve el valor numérico para sumar 15 (`10 -> 8`, `11 -> 9`, `12 -> 10`, resto su propio número).
* `createDeck()`: Genera las 40 cartas de la baraja española en orden determinista.
* `shuffleDeck(deck, rng = Math.random)`: Devuelve una **nueva copia** barajada usando el algoritmo **Fisher-Yates** (aceptar `rng` opcional permite pruebas deterministas).
* `calculateSum(cards)`: Suma la propiedad `value` de un arreglo de cartas.
* `findValidCaptures(playedCard, tableCards)`: Devuelve todas las combinaciones (subconjuntos) de `tableCards` cuya suma junto con `playedCard` sea exactamente `15`.
* `isValidCapture(playedCard, selectedTableCards)`: Valida que `selectedTableCards` represente una captura legal: `selectedTableCards` no está vacío y `playedCard.value + calculateSum(selectedTableCards) === 15`.
* `evaluateInitialTable(tableCards)`:
  * Recibe las **4 cartas** repartidas boca arriba en el centro de la mesa al inicio de la mano.
  * Si las 4 cartas suman exactamente **15** en total, devuelve un resultado que indique **1 escoba de mano** y que esas 4 cartas se capturan.
  * Si las 4 cartas se pueden partir en **dos grupos** disjuntos que cubren las 4 cartas y donde cada grupo suma **15** (total 30), devuelve un resultado que indique **2 escobas de mano** y que esas 4 cartas se capturan.
  * En cualquier otro caso, devuelve **0 escobas** y la mesa queda igual.
  * **Regla de negocio (contexto de uso):** en esta etapa, quien se lleva las cartas de la escoba de mano es el **pie** (repartidor / último en jugar; en 3–4 jugadores también el repartidor). La mesa queda vacía y juega la **mano**. La función debe ser pura; la asignación al jugador pie la hace la lógica de estado/servidor.
  * Ejemplo de forma de retorno sugerida: `{ escobas: 0|1|2, capturedCards: Card[], remainingTable: Card[], groups: Card[][] }`.
* `resolveTurn({ hand, table, playedCardId, selectedTableCardIds, isLastPlayOfRound = false })`:
  * Verifica que `playedCardId` exista en `hand`.
  * Verifica que todos los `selectedTableCardIds` existan en `table` y no estén duplicados.
  * Si `selectedTableCardIds.length === 0`: mueve la carta jugada a `table` (`captured: []`, `isEscoba: false`). **La captura NO es obligatoria**: aunque exista una captura posible, el descarte es válido si el jugador elige no capturar.
  * Si `selectedTableCardIds.length > 0`: valida que la combinación elegida sume `15` (la UI puede ofrecer varias combinaciones, pero el servidor/motor valida la elegida); si no suma `15`, lanza un `Error` descriptivo. Si es válida, remueve la carta de `hand` y las capturadas de `table`, devuelve `captured: [playedCard, ...selectedCards]` e indica `isEscoba: true` si la mesa quedó vacía y `!isLastPlayOfRound`.
  * En la **última jugada de toda la ronda** (cuando ya no quedan cartas por repartir), vaciar la mesa **no** cuenta como escoba (`isEscoba: false`).
* `awardRemainingTableCards({ table, lastCapturerId, players })` (helper puro de cierre de ronda):
  * Al terminar la ronda, si quedan cartas en `table`, se asignan al **último jugador que realizó una captura** (`lastCapturerId`).
  * No genera escoba.
  * Devuelve la estructura de jugadores/mesa actualizada sin mutar los originales (o un resultado equivalente claro para el estado de ronda).
* `calculateRoundScores(players)`: Recibe un arreglo de jugadores `{ id, capturedCards, escobas }` y devuelve los puntos detallados por jugador según las reglas en `docs/README.md`:
  * **Escobas:** 1 punto por cada escoba.
  * **Cartas:** 1 punto al jugador con estrictamente más cartas que todos los demás y que supere el umbral de mayoría según cantidad de jugadores (2 jugadores: >20; 3: >13; 4: >10). En empate/no mayoría, 0.
  * **Oros:** 1 punto al jugador con estrictamente más cartas de `suit === 'oros'` y más de 5. En empate/no mayoría, 0.
  * **7 de Oros:** 1 punto al jugador que posea la carta `'7-oros'`.
  * **Setenta (Sietes):** 1 punto al jugador con más cartas de `rank === 7`. En caso de empate máximo en sietes, desempata quien tenga más cartas de `rank === 6` entre los empatados; si persiste, se compara `rank === 5`, luego `4`, luego `3`, luego `2`, luego `1`. Si persiste el empate total, nadie suma este punto.

---

## Restricciones y Buenas Prácticas

1. **Inmutabilidad:** Ninguna función debe mutar los arreglos u objetos recibidos por parámetro; siempre devolver nuevos arreglos/objetos.
2. **Validación estricta:** Lanzar errores claros (`throw new Error(...)`) ante jugadas ilegales (carta inexistente en mano, cartas duplicadas en selección, suma distinta de 15, cartas de mesa inexistentes) para que el servidor WebSocket pueda capturarlos y enviar mensajes `ERROR` al cliente.
3. **Cero dependencias externas:** Usar únicamente módulos nativos de Node.js (`node:test` y `node:assert/strict`) para las pruebas.
4. **Fuente de reglas:** la referencia funcional del proyecto es `docs/README.md` (este skill la concreta para la Etapa 1).
5. **JavaScript puro (ESM):** No usar TypeScript ni dependencias de build para esta etapa.

---

## Criterios de Aceptación (Tests en `tests/rules.test.js`)

Antes de dar por terminada la Etapa 1, se debe ejecutar `node --test` en la terminal de VS Code y verificar que pasen todos estos casos:

1. **Mazo:** `createDeck()` genera exactamente 40 cartas únicas, sin 8 ni 9, y con los valores de Sota=8, Caballo=9 y Rey=10.
2. **Barajado:** `shuffleDeck()` conserva las 40 cartas sin duplicados ni pérdidas y no muta el mazo original.
3. **Suma 15 y Capturas:**
   * Jugada válida (ej. Rey [10] + 5 de copas [5] = 15).
   * Jugada inválida (ej. suma 14 o 16) lanza error.
   * Descarte sin captura agrega la carta a la mesa.
   * Captura opcional: aunque exista una captura posible, el jugador puede descartar y la jugada es válida.
   * Detección de múltiples combinaciones posibles con `findValidCaptures()`.
4. **Escoba en jugada:**
   * Vaciar la mesa durante la ronda marca `isEscoba: true`.
   * Vaciar la mesa en la última jugada de la ronda (`isLastPlayOfRound: true`) marca `isEscoba: false`.
5. **Escoba de mano (reparto inicial):**
   * 4 cartas iniciales que suman 15 en total => `escobas: 1` y se capturan las 4 cartas.
   * 4 cartas iniciales particionables en dos grupos que suman 15 cada uno (ej. 7+Sota y 7+Sota, total 30) => `escobas: 2` y se capturan las 4 cartas.
   * 4 cartas que suman 30 pero **no** se pueden partir en dos grupos de 15 => `escobas: 0` (no aplica escoba de mano).
   * Caso normal (sin escoba de mano) => `escobas: 0`, mesa intacta.
6. **Cierre de ronda:**
   * Las cartas restantes en la mesa se asignan al último jugador que capturó (`lastCapturerId`).
   * Esa asignación no genera escoba.
7. **Puntuación de Fin de Ronda:**
   * Asignación correcta de puntos por escobas, mayoría de cartas, mayoría de oros, 7 de oros y mayoría de sietes.
   * Manejo correcto de empates en cartas y oros (0 puntos otorgados).
   * Desempate de "Setenta": si empatan en 7, desempata por 6; si empatan en 6, por 5; luego 4, 3, 2, 1. Si persiste el empate total, no se otorga el punto.

---

## Instrucciones de Ejecución

Al aplicar esta skill, genera los archivos solicitados, ejecuta `node --test` para comprobar que todas las pruebas pasan en verde y reporta el resultado antes de pasar a la Etapa 2.
