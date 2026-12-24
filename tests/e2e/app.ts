import { _electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface RunningApp {
  app: ElectronApplication
  page: Page
  folder: string
}

/** Starts the built app on a throwaway library. Pass a folder to reopen an earlier one. */
export async function launchApp(
  folder = mkdtempSync(join(tmpdir(), 'whylight-e2e-'))
): Promise<RunningApp> {
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
  )
  // Set in some terminals, and it would start Electron as plain Node.
  delete env['ELECTRON_RUN_AS_NODE']
  const app = await _electron.launch({
    args: ['.', `--user-data-dir=${join(folder, 'electron')}`],
    env: {
      ...env,
      WHYLIGHT_DATA_DIR: join(folder, 'data'),
      WHYLIGHT_LIBRARY_DIR: join(folder, 'library')
    }
  })
  return { app, page: await app.firstWindow(), folder }
}
