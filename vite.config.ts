// `defineConfig` comes from vitest/config rather than vite so the `test` block
// is typed. Vite's own defineConfig rejects it as an unknown property.
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';

/** Asks for the game, with all its players, along with the page rather than after the first script has run. */
const gameEarly: Plugin = {
  name: 'game-early',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { path, bundle }) {
      if (path !== '/index.html') return [];
      const game = Object.values(bundle ?? {}).find((file) => file.type === 'chunk' && file.isDynamicEntry && file.name === 'game');
      if (!game) throw new Error('No separate file for the game: is it still imported with import() in main.ts?');
      return [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: `./${game.fileName}` }, injectTo: 'head' }];
    },
  },
};

export default defineConfig({
  base: './',
  plugins: [gameEarly],
  build: {
    target: 'es2020',
    sourcemap: true,
    rollupOptions: { input: ['index.html', 'about.html', '404.html'] },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
