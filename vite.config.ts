import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',                 // relative links, so the site works at any GitHub Pages address
  build: {
    assetsInlineLimit: 0,     // keep the audio code as a real file; some browsers refuse it inlined
    rolldownOptions: {
      input: {                // one line per page; add new exhibits here
        home: resolve(import.meta.dirname, 'index.html'),
        bench: resolve(import.meta.dirname, 'bench/index.html'),
      },
    },
  },
});
