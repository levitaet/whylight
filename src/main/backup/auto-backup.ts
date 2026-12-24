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

/** Backs up on closing when something changed, and keeps only the newest few. */
export class AutoBackup {
  constructor(
    private readonly db: Database,
    private readonly backups: BackupService,
    private readonly settings: SettingsStore,
    private readonly folder: () => string
  ) {}

  async runIfNeeded(): Promise<BackupResult | null> {
    const { autoBackup, pdfBackupMode, autoBackupCount } = this.settings.get()
    if (!autoBackup || !(await this.hasUnsavedWork())) return null
    const result = await this.backups.createIn(this.folder(), pdfBackupMode, PREFIX)
    await this.removeOld(autoBackupCount)
    return result
  }

  private async hasUnsavedWork(): Promise<boolean> {
    const lastChange = this.db.prepare('SELECT max(created_at) FROM op_log').pluck().get()
    if (typeof lastChange !== 'string') return false
    const [newest] = await this.existing()
    return !newest || startOf(newest) < fileTimestamp(new Date(lastChange))
  }

  /** Only ever deletes files it named itself. */
  private async removeOld(keep: number): Promise<void> {
    const old = (await this.existing()).slice(Math.max(1, keep))
    await Promise.all(old.map((name) => unlink(join(this.folder(), name))))
  }

  /** Newest first: the names start with the date. */
  private async existing(): Promise<string[]> {
    if (!existsSync(this.folder())) return []
    const names = await readdir(this.folder())
    return names
      .filter((name) => AUTO_BACKUP.test(name))
      .sort()
      .reverse()
  }
}

const startOf = (name: string): string => name.slice(PREFIX.length + 1, PREFIX.length + 20)
