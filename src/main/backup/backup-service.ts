import type { Database } from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  BACKUP_EXTENSION,
  type BackupResult,
  type RestorePreview,
  type RestoreResult
} from '../../shared/backup'
import type { PdfBackupMode } from '../../shared/settings'
import type { LibraryFolder } from '../library/library-folder'
import { packArchive, unpackArchive, type Archive } from './archive'
import { copyLibrary, loadArchive } from './load-archive'
import { copyPdfsIn, copyPdfsOut, countUnavailable, selectPdfs } from './pdf-copies'

interface BackupDependencies {
  db: Database
  library: LibraryFolder
  appVersion: string
  /** Where safety backups go. */
  safetyFolder: string
}

export class BackupService {
  constructor(private readonly deps: BackupDependencies) {}

  async create(path: string, pdfMode: PdfBackupMode): Promise<BackupResult> {
    const { db, library, appVersion } = this.deps
    const createdAt = new Date().toISOString()
    const pdfs = selectPdfs(db, pdfMode)
    const bytes = packArchive(db, { appVersion, createdAt, pdfMode, pdfs })
    await mkdir(dirname(path), { recursive: true })
    await writeFile(`${path}.part`, bytes)
    // Reading it back proves the file on disk is good before it gets its final name.
    unpackArchive(await readFile(`${path}.part`))
    await rename(`${path}.part`, path)
    const { copied, missing } = await copyPdfsOut(path, pdfs, library)
    return { path, createdAt, pdfsCopied: copied, pdfsMissing: missing }
  }

  createIn(folder: string, pdfMode: PdfBackupMode, name = 'Whylight'): Promise<BackupResult> {
    return this.create(freePath(folder, `${name} ${fileTimestamp()}`), pdfMode)
  }

  /** Says what restoring would do. Changes nothing. */
  async preview(path: string): Promise<RestorePreview> {
    const archive = unpackArchive(await readFile(path))
    const { manifest } = archive
    const compare = (table: 'papers' | 'highlights' | 'notes'): RestorePreview['papers'] => ({
      backup: (archive.rows[table] ?? []).filter((row) => row['deleted_at'] === null).length,
      current: this.deps.db
        .prepare(`SELECT count(*) FROM ${table} WHERE deleted_at IS NULL`)
        .pluck()
        .get() as number
    })
    return {
      path,
      createdAt: manifest.createdAt,
      appVersion: manifest.appVersion,
      papers: compare('papers'),
      highlights: compare('highlights'),
      notes: compare('notes'),
      pdfsMissing: countUnavailable(path, manifest.pdfs, this.deps.library)
    }
  }

  /** Replaces the library with a backup, after backing up what's there now. */
  async replaceWith(path: string): Promise<RestoreResult> {
    const { db, library, safetyFolder } = this.deps
    const archive: Archive = unpackArchive(await readFile(path))
    const incoming = loadArchive(archive)
    try {
      const safety = await this.createIn(safetyFolder, 'none', 'Before restore')
      copyLibrary(incoming, db)
      const { restored, missing } = await copyPdfsIn(path, archive.manifest.pdfs, library)
      return { safetyBackup: safety.path, pdfsRestored: restored, pdfsMissing: missing }
    } finally {
      incoming.close()
    }
  }
}

/** Local time, in a form Windows allows in file names: 2026-12-24 20.15.00. */
function fileTimestamp(date = new Date()): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.')
}

function freePath(folder: string, name: string): string {
  for (let copy = 1; ; copy++) {
    const path = join(folder, `${name}${copy === 1 ? '' : ` (${copy})`}.${BACKUP_EXTENSION}`)
    if (!existsSync(path)) return path
  }
}
