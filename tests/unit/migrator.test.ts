import BetterSqlite3 from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/db/connection'
import { latestVersion, migrate, NewerSchemaError, schemaVersion } from '../../src/main/db/migrator'
import { MIGRATIONS } from '../../src/main/db/migrations'
import { USER_TABLES } from '../../src/main/db/tables'

describe('migrate', () => {
  it('has consecutive migration numbers', () => {
    expect(MIGRATIONS.map(({ version }) => version)).toEqual(MIGRATIONS.map((_, i) => i + 1))
  })

  it('brings an empty database to the latest version, once', () => {
    const db = openDatabase(':memory:')
    expect(schemaVersion(db)).toBe(latestVersion())
    migrate(db)
    expect(schemaVersion(db)).toBe(latestVersion())
  })

  it('gives every user table an id, timestamps and soft delete', () => {
    const db = openDatabase(':memory:')
    for (const table of USER_TABLES) {
      const columns = (db.pragma(`table_info(${table})`) as { name: string }[]).map((c) => c.name)
      expect(columns, table).toEqual(
        expect.arrayContaining(['id', 'created_at', 'updated_at', 'deleted_at'])
      )
    }
  })

  it('keeps existing text searchable when the search index changes', () => {
    const db = new BetterSqlite3(':memory:')
    migrate(db, MIGRATIONS.slice(0, 2))
    const at = '2026-01-01'
    db.prepare('INSERT INTO papers (id, created_at, updated_at, title) VALUES (?, ?, ?, ?)').run(
      'p1',
      at,
      at,
      'Counting tides'
    )
    migrate(db)
    db.prepare(`UPDATE papers SET abstract = 'borrowed clocks' WHERE id = 'p1'`).run()
    const found = db.prepare('SELECT count(*) FROM search_docs_fts WHERE search_docs_fts MATCH ?')
    expect(found.pluck().get('"tid"*')).toBe(1)
    expect(found.pluck().get('"clocks"')).toBe(1)
  })

  it('refuses a library from a newer version instead of damaging it', () => {
    const db = new BetterSqlite3(':memory:')
    db.pragma('user_version = 9999')
    expect(() => migrate(db)).toThrow(NewerSchemaError)
  })

  it('rolls everything back when one migration fails', () => {
    const db = new BetterSqlite3(':memory:')
    const broken = [
      { version: 1, name: 'ok', up: () => db.exec('CREATE TABLE a (x)') },
      { version: 2, name: 'broken', up: () => db.exec('not sql') }
    ]
    expect(() => migrate(db, broken)).toThrow()
    expect(schemaVersion(db)).toBe(0)
    expect(db.prepare(`SELECT count(*) AS n FROM sqlite_master`).get()).toEqual({ n: 0 })
  })
})
