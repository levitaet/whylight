import type { Database } from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, rename } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { BackupPdf } from '../../shared/backup'
import type { PdfBackupMode } from '../../shared/settings'
import type { LibraryFolder } from '../library/library-folder'

const FOLDER = 'PDFs'
const copyPath = (backupPath: string, sha256: string): string =>
  join(dirname(backupPath), FOLDER, `${sha256}.pdf`)

/** Which PDFs a backup mode includes. Handwritten notes exist nowhere else, so always those. */
export function selectPdfs(db: Database, mode: PdfBackupMode): BackupPdf[] {
  const wanted = { all: '1', marked: 'coalesce(p.keep_copy, 0)', none: '0' }[mode]
  const rows = db
    .prepare(
      `SELECT f.sha256, f.file_name AS fileName, max(f.kind = 'notes' OR ${wanted}) AS included
       FROM files f LEFT JOIN papers p ON p.id = f.paper_id GROUP BY f.sha256, f.file_name`
    )
    .all() as { sha256: string; fileName: string; included: number }[]
  return rows.map((row) => ({ ...row, included: row.included === 1 }))
}

/** Copies PDFs next to a backup, named by hash, so each is written once for any number of backups. */
export async function copyPdfsOut(
  backupPath: string,
  pdfs: readonly BackupPdf[],
  library: LibraryFolder
): Promise<{ copied: number; missing: number }> {
  let copied = 0
  let missing = 0
  for (const { sha256, fileName } of pdfs.filter(({ included }) => included)) {
    const target = copyPath(backupPath, sha256)
    if (existsSync(target)) continue
    if (!library.has(fileName)) {
      missing++
      continue
    }
    await mkdir(dirname(target), { recursive: true })
    // Renamed at the end, so an interrupted copy never looks complete.
    await copyFile(library.pathOf(fileName), `${target}.part`)
    await rename(`${target}.part`, target)
    copied++
  }
  return { copied, missing }
}

/** Brings back PDFs the library doesn't have, from the folder next to a backup. */
export async function copyPdfsIn(
  backupPath: string,
  pdfs: readonly BackupPdf[],
  library: LibraryFolder
): Promise<{ restored: number; missing: number }> {
  let restored = 0
  let missing = 0
  for (const { sha256, fileName } of pdfs) {
    if (library.has(fileName)) continue
    const source = copyPath(backupPath, sha256)
    if (existsSync(source)) {
      await library.putBack(source, fileName)
      restored++
    } else {
      missing++
    }
  }
  return { restored, missing }
}

export function countUnavailable(
  backupPath: string,
  pdfs: readonly BackupPdf[],
  library: LibraryFolder
): number {
  return pdfs.filter(
    ({ sha256, fileName }) => !library.has(fileName) && !existsSync(copyPath(backupPath, sha256))
  ).length
}
