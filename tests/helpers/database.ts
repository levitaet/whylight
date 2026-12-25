import type { Database } from 'better-sqlite3'
import { CommandBus } from '../../src/main/commands/command-bus'
import { openDatabase } from '../../src/main/db/connection'
import { USER_TABLES } from '../../src/main/db/tables'

export interface TestLibrary {
  db: Database
  bus: CommandBus
}

/** A migrated in-memory library whose clock moves one second per call. */
export function createTestLibrary(start = '2026-06-01T10:00:00.000Z'): TestLibrary {
  const db = openDatabase(':memory:')
  let tick = Date.parse(start)
  const now = (): string => new Date((tick += 1000)).toISOString()
  return { db, bus: new CommandBus(db, now) }
}

/** Every user row, for checking that two states of a library are identical. */
export function dumpUserData(db: Database): Record<string, unknown[]> {
  return Object.fromEntries(
    USER_TABLES.map((table) => [table, db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()])
  )
}
