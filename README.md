# Escoba Online

Juego de cartas **Escoba** para navegador, desarrollado con **Phaser 3 +
TypeScript** dentro de un monorepo gestionado con **pnpm**.

La especificación completa del proyecto está en
[`docs/README.md`](docs/README.md). Este archivo resume la puesta en
marcha y la estructura técnica.

> **Estado:** base del proyecto creada. El motor de reglas y el juego
> todavía no están implementados.

## Requisitos

-   Node.js >= 22.12 (LTS).
-   pnpm 12.x.
-   Git (recomendado para el control de versiones).

## Puesta en marcha

```bash
pnpm install
pnpm dev
```

`pnpm dev` inicia en paralelo el cliente de Vite
(<http://localhost:5173>) y el Worker local de Wrangler.

## Comandos

| Comando           | Propósito                                 |
| ----------------- | ----------------------------------------- |
| `pnpm dev`        | Cliente y servidor en modo desarrollo     |
| `pnpm dev:web`    | Solo el cliente (Vite)                    |
| `pnpm dev:server` | Solo el Worker (Wrangler)                 |
| `pnpm build`      | Compilar el cliente y el Worker           |
| `pnpm test`       | Ejecutar las pruebas con Vitest           |
| `pnpm lint`       | Analizar el código con ESLint             |
| `pnpm typecheck`  | Comprobar los tipos TypeScript            |
| `pnpm deploy`     | Desplegar el Worker en Cloudflare         |

## Estructura

```text
apps/
  web/        Cliente Phaser + Vite
  server/     Worker de Cloudflare (Wrangler)
packages/
  game-core/  Motor de reglas, independiente de Phaser y de la red
  bot-ai/     Lógica de los bots locales
  protocol/   Mensajes y esquemas del protocolo
  shared/     Tipos y utilidades compartidos
tests/
  integration/
docs/         Especificación y documentación del proyecto
```

Los paquetes internos se consumen directamente desde su código
TypeScript (`src/index.ts`), por lo que todavía no necesitan un paso de
compilación propio ni un `build` en `packages/`.
