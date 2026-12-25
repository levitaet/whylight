import { defineConfig } from '@playwright/test'

/** Not a test: makes the pictures in docs/images. `npm run screenshots` after a build. */
export default defineConfig({
  testDir: '.',
  testMatch: 'readme.ts',
  timeout: 60_000,
  reporter: 'list',
  outputDir: '../../test-results/screenshots'
})
