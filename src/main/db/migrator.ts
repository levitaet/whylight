import type { Database } from 'better-sqlite3'
import { MIGRATIONS } from './migrations'
import type { Migration } from './migrations/migration'

export const latestVersion = (migrations: readonly Migration[] = MIGRATIONS): number =>
  migrations.at(-1)?.version ?? 0

export const schemaVersion = (db: Database): number =>
  db.pragma('user_version', { simple: true }) as number

export class NewerSchemaError extends Error {
  constructor(found: number, supported: number) {
    super(
      `This library was saved by a newer Whylight (schema ${found}, this version supports ${supported}). Update Whylight to open it.`
    )
  }
}

/** Runs pending migrations, all or nothing. */
export function migrate(db: Database, migrations: readonly Migration[] = MIGRATIONS): void {
  const current = schemaVersion(db)
  const latest = latestVersion(migrations)
  if (current > latest) throw new NewerSchemaError(current, latest)

  db.transaction(() => {
    for (const migration of migrations.filter(({ version }) => version > current)) {
      migration.up(db)
      db.pragma(`user_version = ${migration.version}`)
    }
  })()
}
