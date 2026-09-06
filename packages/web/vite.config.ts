import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  base: './', // RNF-IPC-7 — em produção carrega de file://
  build: {
    outDir: 'dist',
  },
});
