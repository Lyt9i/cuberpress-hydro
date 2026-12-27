import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { open: '/studio.html' },
  plugins: [react()],
  build: {
    target: 'es2022',
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 6000,
    rolldownOptions: { input: 'studio.html', output: { codeSplitting: false } },
  },
});
