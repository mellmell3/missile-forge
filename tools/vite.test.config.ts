/** Bau zum Prüfen: mit window.game und den Prüfseiten, ohne Server. NODE_ENV=development npx vite build -c tools/vite.test.config.ts */
import { readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

const pages = readdirSync('dev').filter((f) => f.endsWith('.html')).map((f) => `dev/${f}`);
export default defineConfig({
  mode: 'development',
  define: { 'import.meta.env.VITE_BENCH': '"1"' },
  base: './',
  logLevel: 'warn',
  build: { target: 'es2022', outDir: '.shots/test', emptyOutDir: true, minify: false, chunkSizeWarningLimit: 9000, rolldownOptions: { input: ['index.html', 'bureau.html', ...pages] } }
});
