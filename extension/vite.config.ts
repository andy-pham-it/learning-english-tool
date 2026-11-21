import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        background: resolve(__dirname, 'src/background.ts'),
        content: resolve(__dirname, 'src/content.ts'),
        'webapp-bridge': resolve(__dirname, 'src/webapp-bridge.ts'),
      },
      output: {
        entryFileNames: '[name].js',
      },
    },
  },
});
