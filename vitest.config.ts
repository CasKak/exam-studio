import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@server': path.resolve(__dirname, 'server/src'),
    },
  },
  test: {
    environment: 'node',
    include: [
      'server/src/__tests__/**/*.test.ts',
      'client/src/**/__tests__/**/*.test.ts',
      'shared/**/__tests__/**/*.test.ts',
      'electron/**/__tests__/**/*.test.ts',
    ],
    testTimeout: 15000,
  },
});
