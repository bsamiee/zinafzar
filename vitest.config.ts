import { defineConfig } from 'vitest/config';

// --- [COMPOSITION] ---------------------------------------------------------------------

export default defineConfig({ test: { testTimeout: 30_000, hookTimeout: 30_000, restoreMocks: true, unstubEnvs: true, unstubGlobals: true } });
