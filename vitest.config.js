import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: [
      './tests/setup/load-extractor.js',
      './tests/setup/load-deduplicator.js',
      './tests/setup/load-subscription.js',
      './tests/setup/load-graph-builder.js',
      './tests/setup/load-contact-reveal.js',
    ],
    include: ['tests/**/*.test.js'],
  },
});
