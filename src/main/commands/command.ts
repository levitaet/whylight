import type { Database } from 'better-sqlite3'
import type { RowWriter } from './row-writer'

/** Commands can query anything but write only through `rows`. */
export type ReadDatabase = Pick<Database, 'prepare'>

export interface CommandContext {
  rows: RowWriter
  db: ReadDatabase
  now: () => string
}

/**
 * One user action. `apply` does the work; reverting is generic, because the writer records every
 * change (docs/decisions/0001-undo-by-row-diffs.md).
 */
export interface Command<Input, Result> {
  name: string
  /** What the Edit menu shows after "Undo", such as "Edit reason". */
  label: string | ((input: Input) => string)
  apply(context: CommandContext, input: Input): Result
}

export function readOnly(db: Database): ReadDatabase {
  return {
    prepare: ((sql: string) => {
      const statement = db.prepare(sql)
      if (!statement.readonly) throw new Error('Commands must write through the RowWriter')
      return statement
    }) as Database['prepare']
  }
}
