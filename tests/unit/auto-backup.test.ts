import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AutoBackup } from '../../src/main/backup/auto-backup'
import { BackupService } from '../../src/main/backup/backup-service'
import { syncServiceOf } from '../../src/main/backup/synced-folder'
import { SettingsStore } from '../../src/main/settings-store'
import { createLibrary, temporaryFolder } from '../helpers/library'

function autoBackups(chosen = temporaryFolder()): {
  auto: AutoBackup
  settings: SettingsStore
  chosen: string
  fallback: string
} {
  const { db, run, folder: library } = createLibrary()
  run('project.create', { name: 'Thesis' })
  const fallback = temporaryFolder()
  const settings = new SettingsStore(db)
  const backups = new BackupService({ db, library, appVersion: '0.0.0', safetyFolder: fallback })
  const auto = new AutoBackup(db, backups, settings, { chosen: () => chosen, fallback })
  return { auto, settings, chosen, fallback }
}

const olderBackup = (day: number): string => `Whylight auto 2026-01-0${day} 10.00.00.whylight`

describe('automatic backups', () => {
  it('backs up once per change', async () => {
    const { auto, chosen } = autoBackups()
    expect(await auto.runIfNeeded()).toMatchObject({ problem: null })
    expect(await auto.runIfNeeded()).toBeNull()
    expect(readdirSync(chosen)).toHaveLength(1)
  })

  it('does nothing when switched off', async () => {
    const { auto, settings } = autoBackups()
    settings.update({ autoBackup: false })
    expect(await auto.runIfNeeded()).toBeNull()
  })

  it('keeps the newest ones and leaves other files alone', async () => {
    const { auto, settings, chosen } = autoBackups()
    settings.update({ autoBackupCount: 2 })
    const byHand = 'Whylight 2026-01-01 10.00.00.whylight'
    for (const name of [olderBackup(1), olderBackup(2), byHand, 'thesis.docx']) {
      writeFileSync(join(chosen, name), '')
    }
    await auto.runIfNeeded()
    const names = readdirSync(chosen)
    expect(names).toHaveLength(4)
    expect(names).toEqual(expect.arrayContaining([olderBackup(2), byHand, 'thesis.docx']))
  })

  it('falls back to this computer when the chosen folder is unavailable', async () => {
    const blocked = join(temporaryFolder(), 'a file, not a folder')
    writeFileSync(blocked, '')
    const { auto, fallback } = autoBackups(blocked)
    const result = await auto.runIfNeeded()
    expect(result?.problem).toBeInstanceOf(Error)
    expect(readdirSync(fallback)).toHaveLength(1)
  })
})

describe('syncServiceOf', () => {
  it.each([
    ['C:\\Users\\ada\\OneDrive\\Documents\\Whylight', 'OneDrive'],
    ['C:\\Users\\ada\\OneDrive - University\\Whylight', 'OneDrive'],
    ['G:\\My Drive\\Whylight', 'Google Drive'],
    ['G:\\Mi unidad\\Whylight', 'Google Drive'],
    ['C:\\Users\\ada\\Dropbox (Personal)\\w', 'Dropbox'],
    ['C:\\Users\\ada\\AppData\\Local\\Whylight', null],
    ['C:\\Users\\ada\\dropbox-notes\\Whylight', null]
  ])('%s → %s', (path, service) => {
    expect(syncServiceOf(path)).toBe(service)
  })
})
