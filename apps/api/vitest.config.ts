import { defineConfig } from 'vitest/config';

// Integration suites run against a real PostgreSQL database (DATABASE_URL).
// Single-fork execution keeps truncations/migrations deterministic.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    fileParallelism: false,
  },
});
