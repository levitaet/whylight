import type { CommandInput } from '../../shared/commands'
import { changesTo } from '../db/queries/history'
import { isUserTable } from '../db/tables'
import { decodeRow, type SqlRow } from '../db/row-codec'
import type { Command } from './command'
import type { RowPatch } from './row-writer'

/** Puts one item back as it was right after an earlier change. Everything else stays as it is now. */
export const restoreVersion: Command<CommandInput<'history.restoreVersion'>, null> = {
  name: 'history.restoreVersion',
  label: 'Restore earlier version',
  apply({ rows, db }, { table, id, seq }) {
    if (!isUserTable(table)) throw new Error(`Unknown table: ${table}`)
    const older: SqlRow = {}
    for (const { change } of changesTo(db, table, id).filter((entry) => entry.seq > seq)) {
      Object.assign(older, change.before)
    }
    delete older['updated_at']
    delete older['deleted_at']
    rows.update(table, id, decodeRow<RowPatch<typeof table>>(older))
    return null
  }
}

export const restoreFromTrash: Command<CommandInput<'trash.restore'>, null> = {
  name: 'trash.restore',
  label: ({ items }) =>
    items.length === 1 ? 'Restore from trash' : `Restore ${items.length} items`,
  apply({ rows }, { items }) {
    for (const { table, id } of items) {
      if (!isUserTable(table)) throw new Error(`Unknown table: ${table}`)
      rows.restore(table, id)
    }
    return null
  }
}
