# Escoba Online

Juego de cartas **Escoba** para navegador, desarrollado con **Phaser 3 +
TypeScript**. El proyecto contempla partidas locales contra bots y
partidas online entre personas, con soporte inicial para mesas de 2 y 4
jugadores.

> \*\*Estado del proyecto:\*\* planificación y preparación de la base
> técnica. Las reglas exactas de cada variante, la interfaz definitiva y
> algunos parámetros de publicación todavía deben confirmarse.

## Tabla de contenidos

* [Descripción](#descripción)
* [Características previstas](#características-previstas)
* [Tecnologías](#tecnologías)
* [Modos de juego](#modos-de-juego)
* [Arquitectura general](#arquitectura-general)
* [Estructura del repositorio](#estructura-del-repositorio)
* [Requisitos de desarrollo](#requisitos-de-desarrollo)
* [Puesta en marcha](#puesta-en-marcha)
* [Comandos previstos](#comandos-previstos)
* [Principios de desarrollo](#principios-de-desarrollo)
* [Seguridad del modo online](#seguridad-del-modo-online)
* [Pruebas](#pruebas)
* [Publicación](#publicación)
* [Documentación del proyecto](#documentación-del-proyecto)
* [Decisiones pendientes](#decisiones-pendientes)
* [Hoja de ruta](#hoja-de-ruta)

## Descripción

**Escoba Online** será un juego web de cartas basado en el juego
tradicional Escoba. Se podrá jugar:

1. **En modo local**, contra bots, sin necesitar conexión con el
servidor de partidas.
2. **En modo online**, mediante salas privadas a las que los
participantes se incorporarán usando un código o enlace de
invitación.

El cliente deberá adaptarse a navegadores de escritorio y móviles. La
primera versión estará disponible en español y se preparará para
incorporar otros idiomas sin tener que modificar la lógica principal del
juego.

El proyecto priorizará una primera implementación gratuita, usando los planes gratuitos de los servicios cuando sea
posible. Los límites y condiciones de cada proveedor deberán comprobarse
antes de publicar y a medida que crezca el uso.

## Características previstas

* Juego de Escoba con baraja española de 40 cartas.
* Mesas de **2 jugadores (1 contra 1)** y **4 jugadores (2 contra
2)**.
* Modo local contra bots.
* Modo online mediante salas privadas.
* Acceso de invitados (*guest*), sin exigir registro tradicional.
* Interfaz responsive para PC, tabletas y teléfonos.
* Arquitectura preparada para al menos dos idiomas.
* Reconexión a una partida online cuando sea técnicamente posible y la
sesión del invitado siga siendo válida.
* Validación autoritativa de las jugadas online en el servidor.
* Pruebas automatizadas para reglas, bots, protocolo y escenarios de
red.

## Tecnologías

\---

Área                    Tecnología prevista     Uso

\---

Cliente web             Phaser 3                Escena y representación
del juego

Lenguaje                TypeScript              Cliente, reglas
compartidas y servidor

Herramientas frontend   Vite                    Desarrollo y
compilación del cliente

Gestor de paquetes      pnpm workspaces         Monorepo y dependencias

Backend                 Cloudflare Workers      API, identidad de
invitado y enrutamiento

Partidas online         Cloudflare Durable      Estado autoritativo de
Objects                 cada sala

Comunicación            WebSockets              Mensajes en tiempo real

Persistencia de partida SQLite de Durable       Estado necesario para
Objects                 recuperar una partida

Persistencia adicional  Cloudflare D1           Estadísticas, perfiles
(opcional)              o historial futuro

Validación              Zod                     Validación de mensajes
y datos

Pruebas                 Vitest                  Pruebas unitarias e
integración

Desarrollo local y      Wrangler                Entorno y publicación
despliegue                                      de Cloudflare

Control de versiones    Git y GitHub            Historial y
colaboración
---

Las versiones concretas de las dependencias deberán fijarse en los
archivos del proyecto y actualizarse de forma deliberada. No se deben
mezclar APIs o ejemplos de Phaser 3 y Phaser 4.

## Modos de juego

### Modo local

* El cliente ejecuta el motor de reglas.
* Los bots se ejecutan localmente en el navegador.
* No se requiere conexión con Cloudflare para jugar una partida local.
* La lógica de los bots estará separada del motor de reglas y de la
interfaz.
* La dificultad de los bots se podrá ajustar progresivamente.

Dificultades previstas:

* **Fácil:** selección de jugadas legales con decisiones sencillas.
* **Normal:** evaluación de capturas y oportunidades de puntuación.
* **Difícil:** análisis de alternativas y anticipación básica de
respuestas.

Los bots deberán utilizar algoritmos deterministas y comprobables. No se
prevé depender de servicios de IA generativa para tomar decisiones
durante una partida.

### Modo online

* Los jugadores crean o se incorporan a una sala privada.
* Cada sala corresponde a un Durable Object.
* El servidor controla el estado real de la partida.
* Los clientes se comunican con el servidor mediante WebSockets.
* El servidor valida cada acción antes de modificar el estado.
* Cada jugador recibe solamente la información que está autorizado a
conocer.

Las primeras versiones online se centrarán en salas privadas. El
emparejamiento público (*matchmaking*) se deja para una etapa posterior.

### Modalidades de mesa

* **2 jugadores:** enfrentamiento 1 contra 1.
* **4 jugadores:** dos equipos de dos participantes.

Las reglas particulares de cada modalidad deberán quedar definidas en
`docs/GAME\_RULES.md` antes de considerar terminado el motor de reglas.

## Arquitectura general

El proyecto se organizará como un monorepo TypeScript con aplicaciones y
paquetes compartidos.

### Cliente Phaser

El cliente será responsable de:

* Dibujar cartas, mesa, jugadores, marcadores y pantallas.
* Gestionar controles, animaciones y navegación.
* Adaptar la disposición a distintos tamaños de pantalla.
* Mostrar mensajes de estado, conexión y errores.
* Ejecutar las partidas locales y sus bots.
* En modo online, enviar acciones y representar la vista de partida
recibida del servidor.

La interfaz no será la autoridad de las reglas en partidas online.

### Motor de reglas (`game-core`)

El motor de reglas se mantendrá independiente de Phaser y de la red.
Será responsable de:

* Crear y representar la baraja.
* Barajar y repartir.
* Determinar jugadas legales.
* Resolver capturas.
* Detectar escobas.
* Calcular puntuaciones.
* Determinar el final de la partida.

La misma lógica podrá reutilizarse en el modo local y en el servidor,
pero en una partida online el servidor será quien la ejecute y determine
el resultado válido.

### Backend y salas

Cloudflare Workers ofrecerá los puntos de entrada de la API y dirigirá
las conexiones a las salas correspondientes.

Cada Durable Object representará una sala y será responsable de:

* Mantener el estado autoritativo de la partida.
* Controlar turnos y validar jugadas.
* Gestionar participantes y equipos.
* Rechazar acciones inválidas o fuera de turno.
* Enviar a cada participante su vista permitida de la partida.
* Gestionar desconexiones y reconexiones.
* Persistir el estado necesario para recuperarse de una suspensión o
reinicio.

Se deberá diseñar teniendo en cuenta el ciclo de vida de Durable Objects
y su posible hibernación. No se debe depender exclusivamente de
variables en memoria para conservar el estado de una partida.

### Información privada

El servidor no debe enviar a un jugador las cartas ocultas de los demás
participantes. Se generará una vista de estado específica para cada
jugador, por ejemplo mediante una función equivalente a
`createPlayerView(state, playerId)`.

### Persistencia

* El estado operativo de cada partida se guardará en el almacenamiento
SQLite del Durable Object.
* Cloudflare D1 se podrá incorporar más adelante para estadísticas,
perfiles o historial global.
* La primera versión no dependerá de D1 si no es necesario.

## Estructura del repositorio

Estructura inicial prevista:

``` text
Escoba/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── game/
│   │       ├── scenes/
│   │       ├── objects/
│   │       ├── ui/
│   │       ├── network/
│   │       ├── local/
│   │       ├── online/
│   │       ├── assets/
│   │       └── i18n/
│   └── server/
│       ├── src/
│       │   ├── api/
│       │   ├── durable-objects/
│       │   ├── auth/
│       │   ├── lobby/
│       │   └── protocol/
│       ├── migrations/
│       └── wrangler.jsonc
├── packages/
│   ├── game-core/
│   ├── bot-ai/
│   ├── protocol/
│   └── shared/
├── tests/
│   ├── game/
│   ├── bots/
│   ├── network/
│   ├── security/
│   └── integration/
├── docs/
│   ├── PROJECT\_SPEC.md
│   ├── GAME\_RULES.md
│   ├── ARCHITECTURE.md
│   ├── NETWORK\_PROTOCOL.md
│   ├── SECURITY.md
│   ├── DATABASE.md
│   ├── TESTING.md
│   └── DEVELOPMENT\_ROADMAP.md
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.json
├── README.md
└── .gitignore
```

Esta estructura es una guía inicial. Se podrá ajustar durante la
implementación, manteniendo la separación entre cliente, reglas, bots,
protocolo y servidor.

## Requisitos de desarrollo

Instalar las versiones compatibles y vigentes de:

* Node.js LTS.
* pnpm.
* Git.
* Visual Studio Code u otro editor compatible con TypeScript.
* Wrangler para ejecutar y desplegar los componentes de Cloudflare.

Herramientas de asistencia previstas:

* **OpenCode:** agente principal de programación, trabajando sobre las
especificaciones del repositorio.
* **Cline:** segunda opinión opcional para revisar soluciones.
* **Copilot:** apoyo en arquitectura, especificaciones, documentación,
análisis y revisión de código.

Las herramientas de IA deben respetar los documentos de `docs/` y no
cambiar decisiones arquitectónicas sin dejar constancia y obtener
aprobación.

## Puesta en marcha

> Esta sección se completará cuando se creen los archivos de
> configuración y la primera versión ejecutable. Los comandos siguientes
> son una referencia del flujo previsto, no garantizan que el
> repositorio ya esté configurado.

1. Instalar Node.js LTS y pnpm.
2. Clonar el repositorio.
3. Instalar dependencias.
4. Configurar las variables locales necesarias.
5. Ejecutar el cliente y el servidor en modo desarrollo.
6. Ejecutar las pruebas automatizadas.

Flujo orientativo:

``` bash
git clone <URL\_DEL\_REPOSITORIO>
cd escoba-online
pnpm install
pnpm dev
```

No se deben incluir secretos, tokens privados ni credenciales en el
repositorio.

## Comandos previstos

Los scripts definitivos se definirán en el `package.json` raíz. Se prevé
disponer de comandos equivalentes a:

Comando            Propósito

\---

`pnpm dev`         Iniciar el entorno local
`pnpm build`       Compilar las aplicaciones y paquetes
`pnpm test`        Ejecutar las pruebas
`pnpm lint`        Analizar estilo y posibles errores
`pnpm typecheck`   Comprobar los tipos TypeScript
`pnpm deploy`      Desplegar según la configuración del proyecto

Estos nombres son una convención propuesta; no deben considerarse
disponibles hasta que se implementen los scripts.

## Principios de desarrollo

1. **Separación de responsabilidades:** la interfaz, las reglas, los
bots y la red no deben quedar acoplados.
2. **Servidor autoritativo:** en online, el servidor decide qué jugadas
son válidas y cuál es el estado real.
3. **Tipado estricto:** utilizar TypeScript con configuración estricta
y evitar `any` salvo justificación documentada.
4. **Validación de entradas:** validar los mensajes de red y los datos
externos en tiempo de ejecución.
5. **Pruebas primero para las reglas:** cada regla importante debe
tener pruebas automatizadas.
6. **Diseño responsive:** no asumir una única resolución, orientación o
método de entrada.
7. **Internacionalización:** no incrustar textos visibles directamente
en la lógica; utilizar claves de traducción.
8. **Cambios controlados:** no incorporar dependencias o servicios
nuevos sin explicar su necesidad.
9. **Documentación sincronizada:** actualizar los documentos cuando
cambie una decisión o comportamiento relevante.
10. **Simplicidad inicial:** evitar implementar matchmaking, perfiles
complejos o funciones no necesarias para la primera versión.

## Seguridad del modo online

* El cliente no decide el resultado de una partida online.
* El servidor valida identidad, sala, turno, estado y legalidad de
cada acción.
* No se aceptan como confiables los valores de puntuación, cartas
capturadas o ganador enviados por el navegador.
* Los mensajes entrantes se validan mediante esquemas, por ejemplo con
Zod.
* Las acciones deben incluir identificadores para evitar procesar dos
veces un mismo comando.
* Se utilizará una revisión o versión del estado para detectar
acciones atrasadas.
* Los tokens de invitado deben ser aleatorios, firmados o verificables
en el servidor y tener vencimiento.
* La reconexión debe comprobar la identidad de la sesión; no debe
basarse únicamente en un nombre o ID elegido por el cliente.
* Se aplicarán límites de frecuencia y tamaño a los mensajes.
* Los errores y registros no deben exponer tokens ni información
privada.
* Se comprobará que cada participante solo pueda acceder a la sala y a
los datos que le corresponden.

La autenticación de invitados y el mecanismo de cookies o credenciales
para WebSocket se especificarán con más detalle en `docs/SECURITY.md`.

## Pruebas

Se utilizará Vitest para automatizar pruebas. Como mínimo, se cubrirán:

* Construcción y composición de la baraja.
* Barajado y reparto.
* Jugadas legales e ilegales.
* Capturas y escobas.
* Puntuación y fin de partida.
* Comportamiento de los bots.
* Validación de mensajes.
* Acciones fuera de turno.
* Intentos de acceder a información privada.
* Desconexión y reconexión.
* Partidas completas de 2 y 4 jugadores.

También se realizarán pruebas manuales en navegadores de escritorio y
móviles, incluyendo distintas dimensiones y orientaciones de pantalla.

## Publicación

El frontend se podrá publicar mediante Cloudflare Pages o Workers Static
Assets, según la configuración final. El backend se desplegará en
Cloudflare Workers y Durable Objects.

La primera publicación podrá dirigirse a una plataforma web como
itch.io, siempre que se verifiquen sus requisitos y el funcionamiento
del build exportado.

Antes de publicar:

* Ejecutar pruebas y compilación de producción.
* Verificar conexiones WebSocket sobre HTTPS.
* Comprobar el comportamiento en navegadores móviles.
* Revisar límites, cuotas, precios y condiciones vigentes de
Cloudflare.
* Configurar dominios y secretos fuera del código fuente.
* Probar reconexión, cierre de pestaña y abandono de salas.
* Revisar que no se filtren cartas privadas ni credenciales.

## Documentación del proyecto

Los documentos previstos en `docs/` serán la fuente de referencia para
el desarrollo:

* `PROJECT\_SPEC.md`: alcance, objetivos y requisitos funcionales.
* `GAME\_RULES.md`: reglas detalladas de las variantes de Escoba.
* `ARCHITECTURE.md`: componentes y responsabilidades técnicas.
* `NETWORK\_PROTOCOL.md`: mensajes y flujo de comunicación
cliente-servidor.
* `SECURITY.md`: identidad, autorización, validación y amenazas.
* `DATABASE.md`: persistencia y modelo de datos.
* `TESTING.md`: estrategia y criterios de prueba.
* `DEVELOPMENT\_ROADMAP.md`: etapas, prioridades y criterios de
finalización.

## Decisiones pendientes

Antes de cerrar la especificación funcional habrá que confirmar:

* Variante exacta de las reglas de Escoba y diferencias entre
modalidades.
* Sistema de puntuación, desempates y puntos necesarios para ganar.
* Reglas específicas de equipos para 4 jugadores.
* Cantidad de bots permitidos en una mesa local y opciones de
dificultad.
* Si las salas privadas permitirán espectadores.
* Duración y alcance de la identidad de invitado.
* Política de abandono, pausa y reconexión.
* Idiomas iniciales y textos de interfaz.
* Diseño visual definitivo, orientación preferida y controles móviles.

No se deben inventar estas reglas durante la programación. Si una
decisión no está documentada, debe marcarse como pendiente y solicitar
confirmación.

## Hoja de ruta

### Etapa 1 --- Base del proyecto

* Crear el monorepo.
* Configurar TypeScript, pnpm, Vite y Phaser.
* Preparar Vitest y los controles de calidad.
* Crear la documentación inicial.

### Etapa 2 --- Motor de reglas

* Implementar baraja, reparto y turnos.
* Implementar jugadas, capturas, escobas y puntuación.
* Cubrir las reglas con pruebas automatizadas.

### Etapa 3 --- Bots y juego local

* Crear la lógica de bots.
* Integrar el motor con Phaser.
* Completar partidas locales de 2 y 4 jugadores.

### Etapa 4 --- Interfaz y accesibilidad de uso

* Implementar diseño responsive.
* Incorporar traducciones.
* Probar mouse, teclado y controles táctiles.

### Etapa 5 --- Backend y salas online

* Crear Worker y Durable Object.
* Implementar protocolo WebSocket.
* Añadir salas privadas y validación autoritativa.

### Etapa 6 --- Invitados y recuperación

* Implementar identidad temporal.
* Gestionar desconexión y reconexión.
* Persistir y recuperar el estado de las partidas.

### Etapa 7 --- Pruebas y publicación

* Ejecutar pruebas de integración y seguridad.
* Optimizar el build web.
* Desplegar y validar en la plataforma elegida.

### Etapa posterior --- Funciones adicionales

* Matchmaking público.
* Estadísticas e historial.
* Clasificación y perfiles, si se consideran necesarios.

\---

## Nota para agentes de programación

Antes de modificar el proyecto:

1. Leer este README y todos los documentos relevantes de `docs/`.
2. Respetar las decisiones confirmadas y señalar las pendientes.
3. No cambiar Phaser, el backend o la arquitectura sin autorización.
4. No inventar reglas de juego: consultar `GAME\_RULES.md` o pedir
aclaración.
5. Implementar cambios pequeños y verificables.
6. Ejecutar pruebas, análisis estático y comprobación de tipos después
de cada cambio relevante.
7. Actualizar la documentación afectada.
8. Informar qué archivos se modificaron, qué pruebas se ejecutaron y
qué queda pendiente.

