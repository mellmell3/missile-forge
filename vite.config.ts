import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // nur auf diesem Rechner erreichbar, nie im WLAN
  server: { host: 'localhost', port: 5183, strictPort: true, hmr: false },
  preview: { host: 'localhost' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 }
});
