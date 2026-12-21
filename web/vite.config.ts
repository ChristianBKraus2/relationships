/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  optimizeDeps: {
    // Let Vite pre-bundle elkjs for the browser
    include: ['elkjs/lib/elk.bundled.js'],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
