import type { Database } from 'better-sqlite3'
import type { DataChange, UndoState } from '../../shared/api'
import type { UserTable } from '../../shared/entities'
import { USER_TABLES } from '../db/tables'
import { readOnly, type Command } from './command'
import { replayChanges, revertChanges, RowWriter, type RowChange } from './row-writer'

interface LoggedOperation {
  seq: number
  label: string
  changes: string
}

class RolledBack extends Error {}

type Listener = (change: DataChange) => void

/** Runs commands, logs them for undo, and tells listeners what changed. */
export class CommandBus {
  private readonly listeners = new Set<Listener>()

  constructor(
    private readonly db: Database,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  onChange(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  execute<Input, Result>(command: Command<Input, Result>, input: Input): Result {
    const rows = new RowWriter(this.db, this.now)
    const result = this.transaction(() => {
      const value = command.apply({ rows, db: readOnly(this.db), now: this.now }, input)
      const label = typeof command.label === 'string' ? command.label : command.label(input)
      if (rows.changes.length > 0) this.log(command.name, label, rows.changes)
      return value
    })
    if (rows.changes.length > 0) this.notify(rows.changes)
    return result
  }

  /** What a command would return. Nothing is kept. */
  rehearse<Input, Result>(command: Command<Input, Result>, input: Input): Result {
    const rows = new RowWriter(this.db, this.now)
    let result: { value: Result } | undefined
    try {
      this.transaction(() => {
        result = { value: command.apply({ rows, db: readOnly(this.db), now: this.now }, input) }
        throw new RolledBack()
      })
    } catch (error) {
      if (!(error instanceof RolledBack)) throw error
    }
    return result!.value
  }

  /** Returns the label of what was undone, or null when there's nothing to undo. */
  undo(): string | null {
    return this.step(this.nextUndo(), 'undone', revertChanges)
  }

  redo(): string | null {
    return this.step(this.nextRedo(), 'applied', replayChanges)
  }

  undoState(): UndoState {
    return { undo: this.nextUndo()?.label ?? null, redo: this.nextRedo()?.label ?? null }
  }

  /** Tells listeners that everything may have changed, for example after a restore. */
  announceReplacement(): void {
    this.announce([...USER_TABLES])
  }

  private step(
    operation: LoggedOperation | undefined,
    state: 'applied' | 'undone',
    run: (db: Database, changes: RowChange[]) => void
  ): string | null {
    if (!operation) return null
    const changes = JSON.parse(operation.changes) as RowChange[]
    this.transaction(() => {
      run(this.db, changes)
      this.db.prepare('UPDATE op_log SET state = ? WHERE seq = ?').run(state, operation.seq)
    })
    this.notify(changes)
    return operation.label
  }

  private nextUndo(): LoggedOperation | undefined {
    return this.db
      .prepare(`SELECT seq, label, changes FROM op_log WHERE state = 'applied' ORDER BY seq DESC`)
      .get() as LoggedOperation | undefined
  }

  private nextRedo(): LoggedOperation | undefined {
    return this.db
      .prepare(`SELECT seq, label, changes FROM op_log WHERE state = 'undone' ORDER BY seq`)
      .get() as LoggedOperation | undefined
  }

  private log(command: string, label: string, changes: RowChange[]): void {
    // A new action makes the undone ones unreachable, but they stay in the log.
    this.db.prepare(`UPDATE op_log SET state = 'discarded' WHERE state = 'undone'`).run()
    const { lastInsertRowid } = this.db
      .prepare('INSERT INTO op_log (command, label, changes, created_at) VALUES (?, ?, ?, ?)')
      .run(command, label, JSON.stringify(changes), this.now())
    const index = this.db.prepare(
      'INSERT OR IGNORE INTO op_log_rows (seq, table_name, row_id) VALUES (?, ?, ?)'
    )
    for (const { table, id } of changes) index.run(lastInsertRowid, table, id)
  }

  /** Foreign keys are checked at commit, so changes can be replayed in any order. */
  private transaction<T>(run: () => T): T {
    return this.db.transaction(() => {
      this.db.pragma('defer_foreign_keys = ON')
      return run()
    })()
  }

  private notify(changes: readonly RowChange[]): void {
    this.announce([...new Set(changes.map(({ table }) => table))])
  }

  /** For the few writes that aren't commands but show up in the same views. */
  announce(tables: UserTable[]): void {
    const change: DataChange = { tables, undoState: this.undoState() }
    for (const listener of this.listeners) listener(change)
  }
}
