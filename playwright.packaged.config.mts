import { defineConfig } from '@playwright/test';

/** Smoke test of the packaged app in release/ (npm run test:packaged, after npm run dist). */
export default defineConfig({
  testDir: 'tests/packaged',
  timeout: 60_000,
  retries: 0,
  reporter: 'list',
});
