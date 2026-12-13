import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  appType: 'spa',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        pilotage: resolve(process.cwd(), 'pilotage/index.html'),
        coffre: resolve(process.cwd(), 'coffre/index.html'),
      },
      output: {
        manualChunks: {
          markdown: ['marked', 'dompurify', 'highlight.js'],
          diagrams: ['mermaid'],
          graph: ['d3-force'],
        },
      },
    },
  },
});
