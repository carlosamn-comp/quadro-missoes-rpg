import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/setup-tests.ts'],
      globals: true,
      // Parallel module loading can leave atomic component exports undefined on Windows.
      fileParallelism: process.platform !== 'win32',
      server: {
        deps: {
          inline: ['zod'],
        },
      },
    },
  }),
);
