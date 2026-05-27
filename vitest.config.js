import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: [
      './tests/setup/load-extractor.js',
      './tests/setup/load-deduplicator.js',
    ],
    include: ['tests/**/*.test.js'],
  },
});
