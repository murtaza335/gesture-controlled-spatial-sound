import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: { host: 'localhost', port: 5173 },
  build: {
    chunkSizeWarningLimit: 800,
    // two pages: the landing page (index.html) and the studio (studio.html)
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), studio: resolve(import.meta.dirname, 'studio.html') } },
  }, // three.js is lazy-loaded

  test: { environment: 'node', include: ['tests/**/*.test.js'] },
});
