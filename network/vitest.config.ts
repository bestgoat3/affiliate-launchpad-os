import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  // App code uses the automatic JSX runtime (tsconfig jsx: preserve); tests that import pages/OG routes need the same.
  esbuild: { jsx: 'automatic' },
  test: { testTimeout: 60000, hookTimeout: 60000, fileParallelism: false },
  resolve: { alias: { '@': path.resolve(__dirname) } },
});
