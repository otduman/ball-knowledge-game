// `defineConfig` comes from vitest/config rather than vite so the `test` block
// is typed. Vite's own defineConfig rejects it as an unknown property.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    sourcemap: true,
    // The board and the daily run, side by side.
    rollupOptions: { input: ['index.html', 'daily.html'] },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
