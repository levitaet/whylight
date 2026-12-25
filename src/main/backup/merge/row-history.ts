import type { UserTable } from '../../../shared/entities'
import type { ReadDatabase } from '../../commands/command'
import type { RowChange } from '../../commands/row-writer'
import type { SqlRow } from '../../db/row-codec'

/** Reads from the undo log which states a row has been in. */
export class RowHistory {
  /** Changes of one operation by row id. A merge or a big import is one operation with many rows. */
  private readonly operations = new Map<number, Map<string, RowChange[]>>()

  constructor(private readonly db: ReadDatabase) {}

  /** Newest first, starting with the row as it is now. */
  versionsOf(table: UserTable, row: SqlRow): SqlRow[] {
    const versions = [row]
    for (const { table: changed, before } of this.changesTo(table, String(row['id']))) {
      if (changed !== table) continue
      if (!before) break
      versions.push({ ...versions.at(-1), ...before })
    }
    return versions
  }

  private changesTo(table: UserTable, id: string): RowChange[] {
    const operations = this.db
      .prepare(
        `SELECT seq FROM op_log JOIN op_log_rows USING (seq)
         WHERE table_name = ? AND row_id = ? AND state = 'applied' ORDER BY seq DESC`
      )
      .pluck()
      .all(table, id) as number[]
    return operations.flatMap((seq) => (this.operation(seq).get(id) ?? []).toReversed())
  }

  private operation(seq: number): Map<string, RowChange[]> {
    const known = this.operations.get(seq)
    if (known) return known
    const changes = this.db.prepare('SELECT changes FROM op_log WHERE seq = ?').pluck().get(seq)
    const byRow = Map.groupBy(JSON.parse(String(changes)) as RowChange[], ({ id }) => id)
    this.operations.set(seq, byRow)
    return byRow
  }
}
