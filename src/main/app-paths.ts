import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export interface AppPaths {
  dataFolder: string
  database: string
  defaultLibraryFolder: string
}

/** See docs/decisions/0003-live-database-location.md. */
export function resolveAppPaths(env: NodeJS.ProcessEnv = process.env): AppPaths {
  const localAppData = env['LOCALAPPDATA'] ?? app.getPath('appData')
  const dataFolder = env['WHYLIGHT_DATA_DIR'] ?? join(localAppData, 'Whylight')
  mkdirSync(dataFolder, { recursive: true })
  return {
    dataFolder,
    database: join(dataFolder, 'library.db'),
    defaultLibraryFolder: env['WHYLIGHT_LIBRARY_DIR'] ?? join(app.getPath('documents'), 'Whylight')
  }
}
