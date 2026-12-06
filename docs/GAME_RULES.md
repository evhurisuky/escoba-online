# Reglas y Variantes de La Escoba (`GAME_RULES.md`)

Este documento define las reglas oficiales (modo Internacional por defecto) y todas las variantes configurables de **La Escoba** para el motor de juego (`src/engine.ts`) y la pantalla de **Configuración** del cliente.

---

## 1. Configuración por Defecto (Escoba Internacional / Clásica de 15)

Cuando se crea una sala sin personalizar reglas, se aplica el estándar **Internacional**:

- **Mazo:** Baraja española de 40 cartas (sin 8, sin 9 ni comodines).
- **Valores de las cartas para sumar 15:**
  - **As (1):** `1`
  - **2 al 7:** Su valor nominal (`2`, `3`, `4`, `5`, `6`, `7`)
  - **Sota (10):** `8`
  - **Caballo (11):** `9`
  - **Rey (12):** `10`
- **Jugadores:** 2 a 4 jugadores (individual o por parejas en 4 jugadores).
- **Reparto inicial:** 3 cartas a cada jugador y 4 cartas boca arriba en la mesa.
- **Mecánica de turno:**
  - El jugador juega 1 carta de su mano.
  - Si dicha carta junto con una o más cartas de la mesa suma **exactamente 15**, recoge todas esas cartas (baza).
  - Si no puede (o elige no hacerlo cuando el modo *baza obligatoria* está desactivado), deja la carta boca arriba en la mesa.
  - **Escoba:** Si al levantar baza deja la mesa completamente vacía, anota **+1 punto** ("Escoba").
- **Fin de ronda y reparto:**
  - Cuando todos se quedan sin cartas en mano, se reparten 3 cartas más a cada uno desde el mazo (sin poner nuevas cartas en la mesa) hasta agotar el mazo.
  - Al agotarse el mazo y jugarse la última carta, las cartas que queden en la mesa se las lleva el **último jugador que haya hecho baza**.
- **Puntaje objetivo:** **15 puntos** (desempate por mayor puntaje; si persiste, se juega una ronda extra).

---

## 2. Sistema de Puntuación Base (Al final de cada ronda)

En el modo Internacional se reparten los siguientes puntos al finalizar el mazo:

1. **Escobas:** `1 punto` por cada escoba realizada durante la ronda.
2. **Cartas (Mayoría de cartas):** `1 punto` para quien tenga más cartas acumuladas (en 2 jugadores, más de 20). *En caso de empate, nadie suma este punto (configurable).*
3. **Oros (Mayoría de oros):** `1 punto` para quien tenga más cartas del palo de Oros (en 2 jugadores, más de 5). *En caso de empate, nadie suma.*
4. **Siete de Oros (Guindis / Velo / Settebello):** `1 punto` para quien haya capturado el **7 de Oros**.
5. **Setenta (Primera / Sietes):** `1 punto` para quien gane la tabla de "Primera" (mejor combinación de una carta por palo usando la escala de Primera, o simplemente mayoría de Sietes según variante).

---

## 3. Catálogo de Variantes Configurables (Menú de Configuración)

El usuario podrá activar, desactivar o elegir entre las siguientes opciones al crear una sala:

### A. Objetivo de Suma en Mesa (`targetSum`)
- **`15` (Por defecto - Internacional):** Las cartas deben sumar 15.
- **`10` (Escoba de 10):** Valores nominales del 1 al 7; Sota=8, Caballo=9, Rey=10 (el Rey solo hace escoba). Suma objetivo: 10.
- **`21` (Escoba de 21):** Valores nominales completos (Sota=10, Caballo=11, Rey=12). Ideal para partidas con mazo de 48 cartas.

### B. Tipo de Baraja (`deckType`)
- **`spanish_40` (Por defecto):** 40 cartas (1-7, 10-12).
- **`spanish_48`:** 48 cartas (incluye 8 y 9; requiere ajustar valores: ej. 8=8, 9=9, Sota=10, Caballo=11, Rey=12 o modo Escoba de 21).
- **`french_52` / `french_40`:** Baraja francesa (Picas, Corazones, Tréboles, Diamantes; Diamantes reemplaza a Oros).

### C. Modalidad de Juego (`teamMode`)
- **`free_for_all` (Por defecto):** Todos contra todos (2, 3 o 4 jugadores).
- **`teams_2v2`:** 2 contra 2 (4 jugadores sentados alternados; comparten pozo de cartas capturadas y puntos).

### D. Escobas de Mano / Iniciales (`initialTableBonus`)
- **Escoba de Mano (`allowInitialSweep: true` - Por defecto en Internacional):** Si las 4 cartas iniciales puestas en la mesa suman 15 (o 30 en dos grupos de 15), el **repartidor (mano/pie)** se las lleva automáticamente y anota 1 (o 2) escobas antes de jugar.
- **Sin Escoba de Mano (`allowInitialSweep: false`):** Si las 4 cartas iniciales suman 15, se anula el reparto, se baraja de nuevo y se vuelve a repartir.

### E. Reglas de Captura y Obligatoriedad (`captureRules`)
- **Captura Libre (`mandatoryCapture: false` - Por defecto):** Si el jugador tiene una jugada que suma 15, puede elegir no hacerla y tirar otra carta (o la misma) para guardar cartas o evitar dejar mesa fácil.
- **Captura Obligatoria (`mandatoryCapture: true`):** Si el jugador tiene al menos una carta en mano que suma 15 con la mesa, está obligado a levantar baza.
- **Múltiples combinaciones (`capturePriority`):**
  - `player_choice` (Por defecto): Si hay dos formas distintas de sumar 15 (ej. `7 + 8` vs `4 + 4 + 7`), el jugador elige qué cartas llevarse.
  - `max_cards`: Obliga a levantar la combinación que recoja mayor cantidad de cartas.

### F. Reglas de Puntuación Especiales (Variantes Regionales)
1. **Cálculo de Setenta / Sietes (`sevensRule`):**
   - `primera_scale` (Por defecto - Internacional/Italiana): Se toma la mejor carta de cada uno de los 4 palos según la escala: `7 = 21 pts`, `6 = 18 pts`, `As = 16 pts`, `5 = 15 pts`, `4 = 14 pts`, `3 = 13 pts`, `2 = 12 pts`, `Figuras = 10 pts`. Gana el punto quien sume más (requiere tener al menos una carta de cada palo, o suma los disponibles según sub-opción).
   - `majority_sevens` (Variante Rioplatense / Española simplificada): Gana `1 punto` quien tenga **más sietes** (3 o 4 sietes). Si empatan en sietes (2 cada uno), se desempata por **más seises**.
2. **Todos los Oros (`allGoldsBonus`):**
   - `disabled` (Por defecto): Tener los 10 oros solo otorga el punto normal de mayoría de oros.
   - `extra_3_points`: Capturar los 10 oros otorga **+3 puntos** adicionales (o gana la partida automáticamente en variante *Escoba Real*).
3. **Todos los Sietes (`allSevensBonus`):**
   - `disabled` (Por defecto): Solo cuenta para Setenta/Sietes.
   - `extra_2_points`: Capturar los cuatro 7 otorga **+2 puntos** adicionales.
4. **Sota / Caballo / Rey de Oros (`royalGoldsBonus`):**
   - `disabled` (Por defecto).
   - `enabled`: Tener Sota, Caballo y Rey de Oros (la *Napola* o *Estampa*) otorga **+3 puntos** (y +1 por cada carta consecutiva desde el As si se activa *Napola completa*).
5. **Empate en Cartas u Oros (`tieBreakerPoints`):**
   - `none` (Por defecto): Nadie suma el punto en caso de empate.
   - `hand_player`: El punto se lo lleva el jugador que era "mano" (o "pie") en esa ronda.
6. **Puntaje para Ganar (`winScore`):**
   - `15` (Por defecto - Internacional)
   - `21` (Variante larga / Argentina-Uruguay)
   - `30` (Torneo largo)
   - `single_round` (Partida rápida a 1 sola ronda)

### G. Variantes Especiales de Juego (Modos Alternativos)
- **Escoba Común (Clásica):** Se gana sumando puntos hasta `winScore`.
- **Escoba a Perder (Escoba Invertida / La Miseria):** El objetivo es hacer la **menor** cantidad de puntos posible; el primero en llegar a `15` (o `21`) puntos pierde.
- **Escoba con Comodín (`jokerEnabled`):** Se añade 1 comodín que puede tomar cualquier valor necesario para sumar 15 con las cartas de la mesa.
- **Escoba Rápida / Blitz (`turnTimerSeconds`):** Límite de tiempo por turno (`0` = sin límite [por defecto], `15s`, `30s`, `60s`). Si se acaba el tiempo, el servidor descarta automáticamente la carta de menor valor estratégico.

---

## 4. Esquema de Datos (`GameConfig`) para el Backend y Frontend

Esta interfaz debe usarse en `src/types.ts` para sincronizar la pantalla de **Configuración** con el **Durable Object**:

```typescript
export interface GameConfig {
  preset: 'international' | 'argentina' | 'italian_scopa' | 'custom';
  maxPlayers: 2 | 3 | 4;
  teamMode: 'free_for_all' | 'teams_2v2';
  winScore: 15 | 21 | 30 | 1; // 1 = single_round
  targetSum: 10 | 15 | 21;
  deckType: 'spanish_40' | 'spanish_48' | 'french_52';
  allowInitialSweep: boolean;
  mandatoryCapture: boolean;
  capturePriority: 'player_choice' | 'max_cards';
  sevensRule: 'primera_scale' | 'majority_sevens';
  allGoldsBonus: boolean;
  allSevensBonus: boolean;
  royalGoldsBonus: boolean;
  tieBreakerPoints: 'none' | 'hand_player';
  invertedMode: boolean; // Escoba a perder
  jokerEnabled: boolean;
  turnTimerSeconds: 0 | 15 | 30 | 60;
}

export const DEFAULT_INTERNATIONAL_CONFIG: GameConfig = {
  preset: 'international',
  maxPlayers: 2,
  teamMode: 'free_for_all',
  winScore: 15,
  targetSum: 15,
  deckType: 'spanish_40',
  allowInitialSweep: true,
  mandatoryCapture: false,
  capturePriority: 'player_choice',
  sevensRule: 'primera_scale',
  allGoldsBonus: false,
  allSevensBonus: false,
  royalGoldsBonus: false,
  tieBreakerPoints: 'none',
  invertedMode: false,
  jokerEnabled: false,
  turnTimerSeconds: 0,
};
```

---

## 5. Notas para UI/UX (Pantalla de Configuración)
- Mostrar un selector rápido de **Perfiles Predefinidos (Presets)** arriba del todo:
  1. **Internacional (Por defecto)**
  2. **Argentina (21 pts, mayoría de sietes, bonus por todos los oros/sietes)**
  3. **Scopa Italiana (15 pts, escala Primera estricta)**
  4. **Personalizada** (se activa automáticamente si el usuario cambia cualquier interruptor).
- Agrupar las opciones en **Básicas** (Jugadores, Puntaje, Modo Parejas) y **Reglas Avanzadas** (acordeón colapsable para no abrumar al usuario nuevo).