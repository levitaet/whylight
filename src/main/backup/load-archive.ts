import BetterSqlite3, { type Database } from 'better-sqlite3'
import { MIGRATIONS } from '../db/migrations'
import { migrate } from '../db/migrator'
import type { SqlRow } from '../db/row-codec'
import type { Archive } from './archive'
import { BACKUP_TABLES, LOCAL_SETTINGS, type BackupTable } from './tables'

/**
 * Loads a backup into a database of its own and upgrades it to the current schema. Rows from an old
 * backup pass through the same migrations as an old library.
 */
export function loadArchive({ manifest, rows }: Archive): Database {
  const db = new BetterSqlite3(':memory:')
  migrate(
    db,
    MIGRATIONS.filter(({ version }) => version <= manifest.schemaVersion)
  )
  replaceRows(db, rows)
  migrate(db)
  return db
}

/** Replaces the content of a library with another one of the same schema version. */
export function copyLibrary(from: Database, to: Database): void {
  const rows: Archive['rows'] = {}
  for (const table of BACKUP_TABLES) {
    rows[table] = from.prepare(`SELECT * FROM ${table}`).all() as SqlRow[]
  }
  const isLocal = ({ key }: SqlRow): boolean => (LOCAL_SETTINGS as readonly unknown[]).includes(key)
  const localSettings = (to.prepare('SELECT * FROM settings').all() as SqlRow[]).filter(isLocal)
  rows.settings = [...(rows.settings ?? []).filter((row) => !isLocal(row)), ...localSettings]
  replaceRows(to, rows)
}

function replaceRows(db: Database, rows: Archive['rows']): void {
  db.transaction(() => {
    db.pragma('defer_foreign_keys = ON')
    db.prepare('DELETE FROM jobs').run()
    for (const table of [...BACKUP_TABLES].reverse()) db.prepare(`DELETE FROM ${table}`).run()
    for (const table of BACKUP_TABLES) insertAll(db, table, rows[table] ?? [])
  })()
}

function insertAll(db: Database, table: BackupTable, rows: readonly SqlRow[]): void {
  if (rows.length === 0) return
  const known = new Set(
    (db.pragma(`table_info(${table})`) as { name: string }[]).map((c) => c.name)
  )
  const columns = Object.keys(rows[0]).filter((column) => known.has(column))
  const insert = db.prepare(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
  )
  for (const row of rows) insert.run(...columns.map((column) => row[column]))
}
