import type { Database } from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { Entity, UserRows, UserTable } from '../../shared/entities'
import { decodeRow, encodeRow, type SqlRow } from '../db/row-codec'

/**
 * One row's change. Inserts have no `before` and deletes no `after`; updates hold only the columns
 * that changed, so undoing one never touches columns something else wrote later.
 */
export interface RowChange {
  table: UserTable
  id: string
  before: SqlRow | null
  after: SqlRow | null
}

/** The fields a caller may set. Ids are optional: pass one only to keep it stable. */
export type NewRow<T extends UserTable> = Partial<UserRows[T]>
export type RowPatch<T extends UserTable> = Partial<Omit<UserRows[T], keyof Entity>>

export class RowNotFoundError extends Error {
  constructor(table: string, id: string) {
    super(`No row ${id} in ${table}`)
  }
}

/** The only way commands write. Every change is recorded so it can be undone. */
export class RowWriter {
  readonly changes: RowChange[] = []

  constructor(
    private readonly db: Database,
    private readonly now: () => string
  ) {}

  find<T extends UserTable>(table: T, id: string): UserRows[T] | null {
    const row = this.selectRow(table, id)
    return row ? decodeRow<UserRows[T]>(row) : null
  }

  get<T extends UserTable>(table: T, id: string): UserRows[T] {
    const row = this.find(table, id)
    if (!row) throw new RowNotFoundError(table, id)
    return row
  }

  insert<T extends UserTable>(table: T, values: NewRow<T>): UserRows[T] {
    const now = this.now()
    const id = values.id ?? randomUUID()
    const row = encodeRow({ createdAt: now, updatedAt: now, ...values, id })
    insertRow(this.db, table, row)
    // Read it back, so column defaults are part of the recorded change.
    this.changes.push({ table, id, before: null, after: this.selectRow(table, id) })
    return this.get(table, id)
  }

  update<T extends UserTable>(table: T, id: string, patch: RowPatch<T>): UserRows[T] {
    this.applyPatch(table, id, encodeRow(patch))
    return this.get(table, id)
  }

  /** Soft delete. The row and everything attached to it stay in the database. */
  remove(table: UserTable, id: string): void {
    this.applyPatch(table, id, { deleted_at: this.now() })
  }

  restore(table: UserTable, id: string): void {
    this.applyPatch(table, id, { deleted_at: null })
  }

  /** Writes a row exactly as given, timestamps included. For merging another library's rows. */
  overwrite(table: UserTable, id: string, row: SqlRow): void {
    const current = this.selectRow(table, id)
    if (!current) {
      insertRow(this.db, table, row)
      this.changes.push({ table, id, before: null, after: row })
    } else {
      this.write(table, id, changedColumns(current, row))
    }
  }

  private applyPatch(table: UserTable, id: string, patch: SqlRow): void {
    const current = this.selectRow(table, id)
    if (!current) throw new RowNotFoundError(table, id)
    const changed = changedColumns(current, patch)
    if (Object.keys(changed).length === 0) return
    this.write(table, id, { ...changed, updated_at: this.now() })
  }

  private write(table: UserTable, id: string, columns: SqlRow): void {
    const names = Object.keys(columns)
    if (names.length === 0) return
    const current = this.selectRow(table, id)!
    updateRow(this.db, table, id, columns)
    const before = Object.fromEntries(names.map((name) => [name, current[name]]))
    this.changes.push({ table, id, before, after: columns })
  }

  private selectRow(table: UserTable, id: string): SqlRow | null {
    return (
      (this.db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as SqlRow | undefined) ?? null
    )
  }
}

/** Throws on unknown columns: names end up in SQL, so they must come from the schema. */
function changedColumns(current: SqlRow, patch: SqlRow): SqlRow {
  const changed: SqlRow = {}
  for (const [column, value] of Object.entries(patch)) {
    if (!Object.hasOwn(current, column)) throw new Error(`Unknown column ${column}`)
    if (current[column] !== value) changed[column] = value
  }
  return changed
}

export function insertRow(db: Database, table: UserTable, row: SqlRow): void {
  const columns = Object.keys(row)
  if (!columns.every((column) => /^[a-z][a-z0-9_]*$/.test(column))) {
    throw new Error(`Invalid column name in a ${table} row`)
  }
  const placeholders = columns.map(() => '?').join(', ')
  db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`).run(
    ...Object.values(row)
  )
}

function updateRow(db: Database, table: UserTable, id: string, columns: SqlRow): void {
  const assignments = Object.keys(columns).map((column) => `${column} = ?`)
  db.prepare(`UPDATE ${table} SET ${assignments.join(', ')} WHERE id = ?`).run(
    ...Object.values(columns),
    id
  )
}

export function revertChanges(db: Database, changes: readonly RowChange[]): void {
  for (const { table, id, before } of [...changes].reverse()) {
    if (before) updateRow(db, table, id, before)
    else db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id)
  }
}

export function replayChanges(db: Database, changes: readonly RowChange[]): void {
  for (const { table, id, before, after } of changes) {
    if (!after) throw new Error(`Change to ${table} has nothing to replay`)
    if (before) updateRow(db, table, id, after)
    else insertRow(db, table, after)
  }
}
