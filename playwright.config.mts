import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  // One retry: a rare start-up timing failure shows up as "flaky" in the report instead of failing the run.
  retries: 1,
  reporter: 'list',
});
