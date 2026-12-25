import type { Database } from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { BACKUP_FORMAT, type BackupManifest } from '../../shared/backup'
import type { SqlRow } from '../db/row-codec'
import { latestVersion, schemaVersion } from '../db/migrator'
import { BACKUP_TABLES, isLocalSetting, type BackupTable } from './tables'

const MANIFEST = 'manifest.json'
const dataPath = (table: BackupTable): string => `data/${table}.jsonl`
const hashOf = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

export interface Archive {
  manifest: BackupManifest
  rows: Partial<Record<BackupTable, SqlRow[]>>
}

export class InvalidBackupError extends Error {}

type ManifestDetails = Pick<BackupManifest, 'appVersion' | 'createdAt' | 'pdfMode' | 'pdfs'>

/** Turns the database into the bytes of a .whylight file. */
export function packArchive(db: Database, details: ManifestDetails): Uint8Array {
  const files: Record<string, Uint8Array> = {}
  const counts: Record<string, number> = {}
  for (const table of BACKUP_TABLES) {
    const all = db.prepare(`SELECT * FROM ${table}`).all() as SqlRow[]
    const rows = table === 'settings' ? all.filter((row) => !isLocalSetting(row)) : all
    files[dataPath(table)] = strToU8(rows.map((row) => `${JSON.stringify(row)}\n`).join(''))
    counts[table] = rows.length
  }
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    schemaVersion: schemaVersion(db),
    counts,
    hashes: Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, hashOf(bytes)])),
    ...details
  }
  return zipSync({ [MANIFEST]: strToU8(JSON.stringify(manifest, null, 2)), ...files })
}

/** Reads and verifies a .whylight file. Throws InvalidBackupError with a message for the user. */
export function unpackArchive(bytes: Uint8Array): Archive {
  const files = unzip(bytes)
  const manifestBytes = files[MANIFEST]
  if (!manifestBytes) throw new InvalidBackupError('This file is not a Whylight backup.')
  const manifest = JSON.parse(strFromU8(manifestBytes)) as BackupManifest
  if (manifest.format > BACKUP_FORMAT || manifest.schemaVersion > latestVersion()) {
    throw new InvalidBackupError(
      `This backup was made by a newer Whylight (${manifest.appVersion}). Update Whylight to restore it.`
    )
  }
  for (const [path, hash] of Object.entries(manifest.hashes)) {
    if (!files[path] || hashOf(files[path]) !== hash) {
      throw new InvalidBackupError(`This backup is damaged: ${path} doesn't match its checksum.`)
    }
  }
  const rows: Archive['rows'] = {}
  for (const table of BACKUP_TABLES) {
    const data = files[dataPath(table)]
    if (data) rows[table] = parseLines(strFromU8(data))
  }
  return { manifest, rows }
}

function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  try {
    return unzipSync(bytes)
  } catch {
    throw new InvalidBackupError('This file is damaged or not a Whylight backup.')
  }
}

const parseLines = (text: string): SqlRow[] =>
  text
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as SqlRow)
