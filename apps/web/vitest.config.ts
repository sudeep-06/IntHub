import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

const customPlugin: Plugin = {
  name: 'custom-test-plugin',
};

export default defineConfig({
  plugins: [react(), customPlugin] as unknown as never[],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'lru-cache': fileURLToPath(new URL('./tests/mocks/lru-cache.ts', import.meta.url)),
    },
  },
  test: {
    // Supported environment for non-DOM tests is `node`. The jsdom DOM suite
    // (shell.test.tsx) remains blocked — see that file and P5_PRODUCTION_AUDIT.md
    // for the documented jsdom-31 duplicate-React attempt. It is excluded from
    // the node run and must not be reported as passing.
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', 'tests/unit/shell.test.tsx'],
    restoreMocks: true,
    css: false,
  },
});
