import type { Database } from 'better-sqlite3'
import type { UserTable } from '../../../shared/entities'
import type { HistoryEntry } from '../../../shared/views'
import type { RowChange } from '../../commands/row-writer'
import { decodeRow } from '../row-codec'

const BOOKKEEPING = new Set(['createdAt', 'updatedAt'])

interface LoggedChange {
  seq: number
  label: string
  createdAt: string
  change: RowChange
}

/** Changes to one row that are in effect, newest first. */
export function changesTo(
  db: Pick<Database, 'prepare'>,
  table: UserTable,
  id: string
): LoggedChange[] {
  const operations = db
    .prepare(
      `SELECT seq, label, created_at AS createdAt, changes FROM op_log
       JOIN op_log_rows USING (seq)
       WHERE table_name = ? AND row_id = ? AND state = 'applied' ORDER BY seq DESC`
    )
    .all(table, id) as { seq: number; label: string; createdAt: string; changes: string }[]
  return operations.flatMap(({ changes, ...operation }) =>
    (JSON.parse(changes) as RowChange[])
      .filter((change) => change.table === table && change.id === id)
      .reverse()
      .map((change) => ({ ...operation, change }))
  )
}

export function itemHistory(db: Database, table: UserTable, id: string): HistoryEntry[] {
  return changesTo(db, table, id).map(({ change, ...entry }) => {
    const before = decodeRow<Record<string, unknown>>(change.before ?? {})
    const after = decodeRow<Record<string, unknown>>(change.after ?? {})
    return {
      ...entry,
      changes: Object.keys(after)
        .filter((field) => !BOOKKEEPING.has(field))
        .map((field) => ({ field, before: before[field] ?? null, after: after[field] }))
    }
  })
}
