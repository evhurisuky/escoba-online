import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas para publicar el build en subdirectorios (por ejemplo, itch.io).
  base: './',
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
