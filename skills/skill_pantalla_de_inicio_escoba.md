---
name: escoba-pantalla-inicio
description: Construir la pantalla de inicio (Menú Principal) ligera en HTML5 semántico, CSS3 puro y JavaScript (ES Modules) con abanico decorativo del 7 y 10 de oros, título principal, selección de meta y navegación modular.
---

# Skill: Implementación de la Pantalla de Inicio (Menú Principal)

## Objetivo

Crear la pantalla de bienvenida y navegación principal de **La Escoba** dentro de la interfaz web (`client/`), manteniendo la arquitectura ligera (100% HTML5, CSS3 y JavaScript puro, sin `<canvas>` ni imágenes externas).

Esta vista funcionará como el punto de entrada de la aplicación, permitiendo iniciar inmediatamente una partida local contra CPU, conservar la selección de meta (15/21) que ya existe, y dejar preparada la futura integración con el modo multijugador online de la Etapa 3.

**Importante:** ésta pantalla reemplaza el lobby overlay actual (`#lobbyOverlay`) usado en la Etapa 2. No deben coexistir dos menús de inicio.

## Archivos a Modificar / Generar

1. `client/index.html` (agregar la sección `<section id="home-screen">`, envolver el tablero en `<section id="game-screen">` y eliminar/reemplazar `#lobbyOverlay`).
2. `client/css/styles.css` (estilos de centrado, abanico de cartas 7 y 10 de oros, tipografía del título `ESCOBA`, botonera vertical y panel mínimo de configuración/meta).
3. `client/js/main.js` (lógica de navegación entre vistas, inicio de partida local con meta seleccionada, y manejadores de eventos de los 4 botones).
4. `client/js/render.js` (solo ajustes menores si hace falta: reutilizar `renderCard()`/`showBanner()`; retirar o dejar sin uso `showLobby()` para evitar doble flujo).

## Especificación Visual y Estructural

### 1. Distribución General (`#home-screen`)

* **Contenedor Principal:** Vista de pantalla completa (`min-height: 100dvh`), centrada vertical y horizontalmente mediante Flexbox (`display: flex; flex-direction: column; align-items: center; justify-content: center;`).
* **Fondo:** Coherente con el paño de juego (gradiente radial verde tapete oscuro con textura sutil en CSS).
* **Visibilidad inicial:** `#home-screen` visible al cargar; `#game-screen` oculto hasta que el usuario pulse `JUGAR`.
* **Orden Vertical (de arriba hacia abajo):**
  1. **Abanico de Cartas (Superior Central):** El **7 de Oros** y la **Sota (10) de Oros**.
  2. **Título Principal:** Texto grande `"ESCOBA"`.
  3. **Menú de Botones:** 4 botones apilados verticalmente con ancho uniforme.
  4. **Indicador de meta (discreto):** texto pequeño debajo de la botonera (ej. `Meta: 15 puntos`) que refleje la configuración actual.

### 2. Abanico Decorativo (7 y 10 de Oros)

* Renderizado utilizando exactamente los mismos componentes/clases CSS de cartas creados en la Etapa 2 (`data-card-id="7-oros"` y `data-card-id="10-oros"`), sin duplicar estilos ni usar imágenes.
* Las cartas del abanico deben generarse con `renderCard()` de `client/js/render.js` (o reutilizar su markup equivalente) para mantener consistencia visual absoluta con el tablero.
* El abanico es **decorativo**: no seleccionable, sin handlers de juego.
* **Composición en Abanico:**
  * Contenedor relativo (`.home-fan`) que agrupa ambas cartas.
  * **Carta izquierda (`7-oros`):** Rotada ligeramente hacia la izquierda (`transform: translateX(-18px) rotate(-12deg)`), con brillo o borde dorado sutil destacando su valor especial en el juego.
  * **Carta derecha (`10-oros`):** Superpuesta ligeramente por delante (`z-index: 2`) y rotada hacia la derecha (`transform: translateX(18px) rotate(12deg)`).
  * **Microinteracción:** Al pasar el cursor sobre el abanico (`:hover`), las cartas se abren un poco más (`rotate(-16deg)` y `rotate(16deg)`) con transición suave (`transition: transform 0.25s ease`).

### 3. Título Principal (`ESCOBA`)

* Ubicado inmediatamente debajo del abanico de cartas.
* Tipografía de alto impacto (`font-size: clamp(2.8rem, 8vw, 5rem)`), mayúsculas (`text-transform: uppercase`), espaciado amplio entre letras (`letter-spacing: 0.14em`), color claro/dorado cálido y sombra proyectada (`text-shadow`) para darle relieve sobre el tapete verde.

### 4. Botonera Principal (4 Botones)

Debajo del título se disponen 4 botones apilados en columna (`width: min(280px, 82vw)`, `gap: 0.85rem`) en este orden exacto:

1. **`JUGAR` (Acción Primaria - Funcional):**
   * Estilo destacado (color dorado/ámbar cálido con texto oscuro y contraste alto).
   * **Comportamiento:** Oculta `#home-screen` (añadiendo clase `.hidden`), muestra `#game-screen` e inicializa una nueva partida local contra CPU usando la lógica existente de la Etapa 2, con la **meta seleccionada** (por defecto 15).
2. **`MULTIJUGADOR` (Preparado para Etapa 3):**
   * Estilo secundario (fondo translúcido oscuro con borde claro o sutil).
   * **Comportamiento actual:** muestra un aviso no intrusivo (usar `showBanner()` existente o un toast equivalente) con texto tipo `"Próximamente: salas online"` sin romper el flujo ni lanzar errores en consola.
   * **Hook para Etapa 3:** dejar preparada una función/handler claro (ej. `openMultiplayerLobby()`) para que en la Etapa 3 abra el flujo de **Crear sala / Unirse a sala** (apodo + código) en lugar del toast.
3. **`CONFIGURACIÓN` (Mínimo funcional):**
   * Estilo secundario uniforme con el resto del menú.
   * **Comportamiento:** abre un panel mínimo/modal pequeño para seleccionar la meta de partida (`15` o `21` puntos, por defecto `15`). Al confirmar/cambiar, actualiza el indicador de meta en la home y el valor usado por `JUGAR`.
   * Esta configuración mínima conserva la funcionalidad que ya existía en el lobby anterior; dejar el panel preparado para futuras opciones (sonido, etc.).
4. **`AYUDA` (Placeholder):**
   * Estilo secundario uniforme con el resto del menú.
   * **Comportamiento:** botón presente e interactivo visualmente (hover/active). Por ahora muestra aviso `"Próximamente: reglamento"` (o queda preparado con `data-status="pending"`) sin errores; reservado para mostrar el reglamento resumido en un modal futuro.

## Navegación y Estado (SPA ligera)

* Alternar vistas mediante una clase `.hidden { display: none !important; }` sobre `<section id="home-screen">` y `<section id="game-screen">`.
* `#game-screen` debe envolver el área de juego actual (topbar + tablero/mesa + mano + overlays propios del juego).
* El botón **`Salir / Reiniciar`** del tablero debe:
  * limpiar/reiniciar el estado de la partida local;
  * ocultar `#game-screen`;
  * mostrar `#home-screen` (no el lobby overlay antiguo).
* En modo online (Etapa 3) ese mismo botón además cerrará WS / enviará `LEAVE` y volverá a la home.
* La meta seleccionada debe mantenerse en memoria de la UI (y opcionalmente en `localStorage`) para que al volver a la home no se pierda.

## Restricciones y Buenas Prácticas

1. **Reutilización de Cartas:** El 7 de Oros y el 10 de Oros del abanico deben generarse con la misma función de renderizado de cartas de `render.js` para mantener consistencia visual absoluta entre el menú y el tablero.
2. **Navegación Limpia (SPA Ligera):** No usar routing externo; alternar vistas con clases/estado simple.
3. **Accesibilidad:** Utilizar etiquetas `<button type="button">` semánticas, estados `:focus-visible` claros para navegación por teclado y contraste adecuado.
4. **Sin duplicar flujos:** eliminar el uso del `#lobbyOverlay` antiguo; `JUGAR`/`CONFIGURACIÓN` deben cubrir el inicio local y la meta.
5. **Compatibilidad con Etapa 3:** la home debe poder evolucionar a dos entradas (`Solo vs CPU` y `Multijugador`) sin rehacer la pantalla.

## Criterios de Aceptación

Antes de dar por completada esta pantalla:

1. Al abrir `client/index.html` en el navegador (vía Live Server en VS Code), lo primero que se visualiza es la pantalla de inicio centrada (no el lobby overlay anterior).
2. En la parte superior central se distinguen claramente el **7 de Oros** y el **10 de Oros** formando un abanico limpio.
3. Justo debajo aparece el título **`ESCOBA`** en letras grandes y debajo los 4 botones en orden exacto: **`JUGAR`**, **`MULTIJUGADOR`**, **`CONFIGURACIÓN`** y **`AYUDA`**.
4. Se muestra la meta actual (15 por defecto) y se puede cambiar a 15/21 desde `CONFIGURACIÓN`.
5. Al hacer clic en **`JUGAR`**, se oculta la pantalla de inicio y arranca correctamente la partida local contra CPU con la meta seleccionada.
6. El botón **`Salir / Reiniciar`** vuelve a la pantalla de inicio.
7. Los botones **`MULTIJUGADOR`**, **`CONFIGURACIÓN`** y **`AYUDA`** responden visualmente al clic/hover sin provocar errores en la consola (y `MULTIJUGADOR`/`AYUDA` muestran aviso placeholder).