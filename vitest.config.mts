import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';

// `.mts`, not `.ts`: this package has no "type": "module", so a .ts config is
// loaded as CommonJS and vitest 4's own ESM-only dependencies fail to require.
export default defineConfig({
  test: {
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
});
