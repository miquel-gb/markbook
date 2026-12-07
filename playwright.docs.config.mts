import { defineConfig } from '@playwright/test';

/** Screenshots for the README and the manual (npm run docs:images), written to docs/images/. */
export default defineConfig({
  testDir: 'tests/docs',
  timeout: 120_000,
  retries: 0,
  reporter: 'list',
});
