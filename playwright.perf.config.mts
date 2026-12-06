import { defineConfig } from '@playwright/test';

/** Performance benchmark (npm run test:perf); kept out of the e2e suite because timings vary. */
export default defineConfig({
  testDir: 'tests/perf',
  timeout: 120_000,
  retries: 0,
  reporter: 'list',
});
