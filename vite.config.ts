import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    hmr: false,
    ws: false,
    watch: {
      ignored: ['**/problems/**', '**/solutions/**', '**/.build/**', '**/.agents/**'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
