import type { Database } from 'better-sqlite3'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BackupService } from '../../src/main/backup/backup-service'
import { SettingsStore } from '../../src/main/settings-store'
import type { LibraryFolder } from '../../src/main/library/library-folder'
import { dumpUserData } from '../helpers/database'
import { createLibrary, temporaryFolder, type LibraryHarness } from '../helpers/library'

const backupsFor = (db: Database, library: LibraryFolder, safetyFolder: string): BackupService =>
  new BackupService({ db, library, appVersion: '0.0.0', safetyFolder })

async function filledLibrary(): Promise<LibraryHarness & { paperId: string }> {
  const library = createLibrary()
  const { paperId } = await library.importFixture('lanterns-v1.pdf')
  await library.importFixture('tides.pdf')
  const kept = await library.highlight(paperId, 'Readers mark far more than they later use.')
  const deleted = await library.highlight(paperId, 'We did not measure whether')
  library.run('highlight.update', { id: kept.id, patch: { reason: 'Línea con "comillas"\n✓' } })
  const author = {
    personId: null,
    affiliation: null,
    isCorresponding: true,
    isEqualContribution: false
  }
  library.run('metadata.edit', {
    paperId,
    values: { title: 'Lanterns' },
    authors: [{ ...author, name: 'Ada Moreno' }],
    venue: 'Journal of Reading'
  })
  library.run('highlight.remove', { ids: [deleted.id] })
  return { ...library, paperId }
}

describe('backup round trip', () => {
  it('restores every row, trash and undo history included, on an empty computer', async () => {
    const source = await filledLibrary()
    const folder = temporaryFolder()
    const { path } = await backupsFor(source.db, source.folder, folder).createIn(folder, 'all')

    const target = createLibrary()
    const restored = backupsFor(target.db, target.folder, temporaryFolder())
    const result = await restored.replaceWith(path)

    expect(dumpUserData(target.db)).toEqual(dumpUserData(source.db))
    expect(result).toMatchObject({ pdfsRestored: 2, pdfsMissing: 0 })
    const { fileName } = source.db.prepare('SELECT file_name AS fileName FROM files').get() as {
      fileName: string
    }
    expect(target.folder.has(fileName)).toBe(true)
    expect(target.bus.undo()).toBe('Delete 1 highlight')
  })

  it('previews without changing anything', async () => {
    const source = await filledLibrary()
    const folder = temporaryFolder()
    const { path } = await backupsFor(source.db, source.folder, folder).createIn(folder, 'none')
    const target = createLibrary()
    const before = dumpUserData(target.db)
    expect(await backupsFor(target.db, target.folder, folder).preview(path)).toMatchObject({
      papers: { backup: 2, current: 0 },
      highlights: { backup: 1, current: 0 },
      pdfsMissing: 2
    })
    expect(dumpUserData(target.db)).toEqual(before)
  })

  it('backs up the current library before replacing it', async () => {
    const source = await filledLibrary()
    const folder = temporaryFolder()
    const backups = backupsFor(source.db, source.folder, folder)
    const { path } = await backups.createIn(folder, 'none')
    source.run('paper.remove', { ids: [source.paperId] })
    const atRestore = dumpUserData(source.db)

    const { safetyBackup } = await backups.replaceWith(path)
    expect(dumpUserData(source.db)).not.toEqual(atRestore)
    await backups.replaceWith(safetyBackup)
    expect(dumpUserData(source.db)).toEqual(atRestore)
  })

  it('keeps folders set on this computer', async () => {
    const source = await filledLibrary()
    new SettingsStore(source.db).update({ libraryFolder: 'D:\\Old computer', theme: 'sepia' })
    const folder = temporaryFolder()
    const { path } = await backupsFor(source.db, source.folder, folder).createIn(folder, 'none')
    const target = createLibrary()
    const settings = new SettingsStore(target.db)
    settings.update({ libraryFolder: 'C:\\Mine' })
    await backupsFor(target.db, target.folder, folder).replaceWith(path)
    expect(settings.get()).toMatchObject({ libraryFolder: 'C:\\Mine', theme: 'sepia' })
  })
})

describe('what stays out of a backup', () => {
  it('leaves out secrets and folders of this computer', async () => {
    const { db, folder: library } = createLibrary()
    const settings = {
      openAlexKey: 'sk-secret',
      libraryFolder: 'D:\\Private',
      theme: 'dark'
    } as const
    new SettingsStore(db).update(settings)
    const folder = temporaryFolder()
    const { path } = await backupsFor(db, library, folder).createIn(folder, 'none')
    const files = unzipSync(readFileSync(path))
    const everything = Object.values(files)
      .map((bytes) => strFromU8(bytes))
      .join('\n')
    expect(everything).toContain('theme')
    expect(everything).not.toMatch(/sk-secret|Private/)
  })
})

describe('PDF modes', () => {
  it('copies only papers marked to keep, once', async () => {
    const { db, folder: library, run, paperId } = await filledLibrary()
    run('paper.update', { ids: [paperId], patch: { keepCopy: true } })
    const folder = temporaryFolder()
    const backups = backupsFor(db, library, folder)
    expect(await backups.createIn(folder, 'marked')).toMatchObject({ pdfsCopied: 1 })
    expect(await backups.createIn(folder, 'marked')).toMatchObject({ pdfsCopied: 0 })
    expect(readdirSync(join(folder, 'PDFs'))).toHaveLength(1)
  })

  it('copies none, except handwritten notes', async () => {
    const { db, folder: library } = await filledLibrary()
    db.prepare(`UPDATE files SET kind = 'notes' WHERE original_name = 'tides.pdf'`).run()
    const folder = temporaryFolder()
    expect(await backupsFor(db, library, folder).createIn(folder, 'none')).toMatchObject({
      pdfsCopied: 1
    })
  })

  it('reports a PDF it could not copy', async () => {
    const { db, folder: library, importFixture } = createLibrary()
    const { file } = await importFixture('tides.pdf')
    rmSync(library.pathOf(file.fileName))
    const folder = temporaryFolder()
    expect(await backupsFor(db, library, folder).createIn(folder, 'all')).toMatchObject({
      pdfsCopied: 0,
      pdfsMissing: 1
    })
  })
})

describe('bad backups', () => {
  async function changedBackup(
    change: (files: Record<string, Uint8Array>) => void
  ): Promise<{ backups: BackupService; path: string; db: Database }> {
    const { db, folder: library } = await filledLibrary()
    const folder = temporaryFolder()
    const backups = backupsFor(db, library, folder)
    const { path } = await backups.createIn(folder, 'none')
    const files = unzipSync(readFileSync(path))
    change(files)
    writeFileSync(path, zipSync(files))
    return { backups, path, db }
  }

  it('refuses damaged data and leaves the library alone', async () => {
    const { backups, path, db } = await changedBackup((files) => {
      files['data/papers.jsonl'] = strToU8('{}')
    })
    const before = dumpUserData(db)
    await expect(backups.replaceWith(path)).rejects.toThrow(/damaged/)
    expect(dumpUserData(db)).toEqual(before)
  })

  it('refuses a backup from a newer version', async () => {
    const { backups, path } = await changedBackup((files) => {
      const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']))
      files['manifest.json'] = strToU8(JSON.stringify({ ...manifest, schemaVersion: 9999 }))
    })
    await expect(backups.preview(path)).rejects.toThrow(/newer Whylight/)
  })

  it('refuses a file that is something else', async () => {
    const folder = temporaryFolder()
    const path = join(folder, 'x.whylight')
    writeFileSync(path, 'hello')
    const { db, folder: library } = createLibrary()
    await expect(backupsFor(db, library, folder).preview(path)).rejects.toThrow(/not a Whylight/)
    expect(existsSync(path)).toBe(true)
  })
})
