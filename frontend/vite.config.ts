import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    // CI runners and loaded dev machines are slower than the 5s default.
    testTimeout: 20_000,
    setupFiles: ['./tests/setup.ts'],
    css: false,
  },
});
