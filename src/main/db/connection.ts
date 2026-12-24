import BetterSqlite3, { type Database } from 'better-sqlite3'
import { latestVersion, migrate, schemaVersion } from './migrator'

interface OpenOptions {
  /** Called when an existing library is about to change schema, so it can be copied first. */
  beforeMigrate?: (db: Database, fromVersion: number) => void
}

export function openDatabase(path: string, { beforeMigrate }: OpenOptions = {}): Database {
  const db = new BetterSqlite3(path)
  try {
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    db.pragma('synchronous = NORMAL')
    const version = schemaVersion(db)
    if (version > 0 && version < latestVersion()) beforeMigrate?.(db, version)
    migrate(db)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
