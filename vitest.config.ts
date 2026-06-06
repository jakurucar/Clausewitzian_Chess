import { defineConfig, mergeConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default mergeConfig(
  defineConfig({ plugins: [react()] }),
  defineConfig({
    test: {
      include: ['src/**/*.test.ts'],
      exclude: ['src/**/*.slow.test.ts'],
      testTimeout: 10_000,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.ts', 'app.js'],
        exclude: ['src/**/*.test.ts', 'src/**/*.slow.test.ts', 'src/test/perft-oracle.ts'],
        reporter: ['text', 'lcov', 'json-summary'],
        thresholds: {
          lines: 95,
          functions: 95,
          branches: 90,
          statements: 95,
        },
      },
    },
  }),
);
