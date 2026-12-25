import type { Database } from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { BACKUP_EXTENSION, type BackupResult } from '../../shared/backup'
import type { SettingsStore } from '../settings-store'
import type { BackupService } from './backup-service'
import { fileTimestamp } from './file-timestamp'

const PREFIX = 'Whylight auto'
const AUTO_BACKUP = new RegExp(`^${PREFIX} \\d{4}-\\d{2}-\\d{2}.*\\.${BACKUP_EXTENSION}$`)

interface AutoBackupResult extends BackupResult {
  /** Why the backup isn't in the folder the user chose. */
  problem: Error | null
}

/** Backs up on closing when something changed, and keeps only the newest few. */
export class AutoBackup {
  constructor(
    private readonly db: Database,
    private readonly backups: BackupService,
    private readonly settings: SettingsStore,
    /** `fallback` is for when a drive is unplugged or Google Drive isn't running. */
    private readonly folders: { chosen: () => string; fallback: string }
  ) {}

  async runIfNeeded(): Promise<AutoBackupResult | null> {
    if (!this.settings.get().autoBackup) return null
    const chosen = this.folders.chosen()
    try {
      if (!(await this.hasUnsavedWork(chosen))) return null
      return { ...(await this.backUpTo(chosen)), problem: null }
    } catch (error) {
      const problem = error instanceof Error ? error : new Error(String(error))
      return { ...(await this.backUpTo(this.folders.fallback)), problem }
    }
  }

  private async backUpTo(folder: string): Promise<BackupResult> {
    const { pdfBackupMode, autoBackupCount } = this.settings.get()
    const result = await this.backups.createIn(folder, pdfBackupMode, PREFIX)
    await removeOld(folder, autoBackupCount)
    return result
  }

  private async hasUnsavedWork(folder: string): Promise<boolean> {
    const lastChange = this.db.prepare('SELECT max(created_at) FROM op_log').pluck().get()
    if (typeof lastChange !== 'string') return false
    const [newest] = await existing(folder)
    return !newest || startOf(newest) < fileTimestamp(new Date(lastChange))
  }
}

/** Only ever deletes files it named itself. One that can't be deleted now goes next time. */
async function removeOld(folder: string, keep: number): Promise<void> {
  const old = (await existing(folder)).slice(Math.max(1, keep))
  await Promise.allSettled(old.map((name) => unlink(join(folder, name))))
}

/** Newest first: the names start with the date. */
async function existing(folder: string): Promise<string[]> {
  if (!existsSync(folder)) return []
  const names = await readdir(folder)
  return names
    .filter((name) => AUTO_BACKUP.test(name))
    .sort()
    .reverse()
}

const startOf = (name: string): string => name.slice(PREFIX.length + 1, PREFIX.length + 20)
