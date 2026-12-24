import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 40_000,
  expect: { timeout: 10_000 },
  // Each test has its own app and library, so they can run side by side.
  fullyParallel: true,
  workers: 3,
  reporter: 'list'
})
