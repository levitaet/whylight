import type { UserTable } from '../../../shared/entities'
import type { MergeChoices, MergeConflict, MergeSummary, Side } from '../../../shared/backup'
import type { Command, CommandContext, ReadDatabase } from '../../commands/command'
import { isInside } from '../../commands/organize-commands'
import type { SqlRow, SqlValue } from '../../db/row-codec'
import { USER_TABLES } from '../../db/tables'
import { fieldLabel, isAsked, isFetchedValue, itemName, valueText } from './conflict-text'
import { isBlank, isSameContent, isSameText, mergeRow, type ColumnGroup } from './merge-row'
import { RowHistory } from './row-history'
import { SameThingFinder } from './same-thing'

interface MergeInput {
  /** The other library, with the current schema. */
  theirs: ReadDatabase
  choices: MergeChoices
  hasFile: (fileName: string) => boolean
}

export interface MergeOutcome extends MergeSummary {
  /** Ids of this library, by the ids the other one uses for the same things. */
  sameThings: ReadonlyMap<string, string>
}

const COLUMN_GROUPS: Partial<Record<UserTable, ColumnGroup[]>> = {
  highlights: [
    [
      'file_id',
      'page',
      'anchors',
      'sort_offset',
      'quote_exact',
      'quote_prefix',
      'quote_suffix',
      'anchor_state'
    ]
  ],
  papers: [['citation_count', 'citation_count_at']]
}
const JSON_WITH_IDS = ['query', 'paper_source', 'columns']
/** Values that only one row can have. A second one goes without. */
const EXCLUSIVE: Partial<Record<UserTable, string>> = {
  papers: 'citation_key',
  highlight_kinds: 'shortcut'
}

/** Combines this library with a backup of another one. docs/decisions/0010-merging-libraries.md */
export const mergeLibrary: Command<MergeInput, MergeOutcome> = {
  name: 'library.merge',
  label: 'Merge backup',
  apply: (context, input) => new LibraryMerge(context, input).run()
}

class LibraryMerge {
  private readonly sameThings = new Map<string, string>()
  private readonly finder: SameThingFinder
  private readonly myHistory: RowHistory
  private readonly theirHistory: RowHistory
  private readonly added = { papers: 0, highlights: 0, notes: 0 }
  private readonly conflicts: MergeConflict[] = []
  private changed = 0

  constructor(
    private readonly context: CommandContext,
    private readonly input: MergeInput
  ) {
    this.finder = new SameThingFinder(context.db, input.theirs)
    this.myHistory = new RowHistory(context.db)
    this.theirHistory = new RowHistory(input.theirs)
  }

  run(): MergeOutcome {
    for (const table of USER_TABLES) {
      const isKnown = ({ id }: SqlRow): boolean => this.myRow(table, id) !== null
      const { known = [], unknown = [] } = Object.groupBy(this.theirRows(table), (row) =>
        isKnown(row) ? 'known' : 'unknown'
      )
      // Known rows first: one that was deleted makes room for a new one that replaces it.
      for (const row of known) this.reconcile(table, this.myRow(table, row['id'])!, row)
      for (const row of unknown) this.add(table, row)
    }
    const { added, changed, conflicts, sameThings } = this
    return { added, changed, conflicts, sameThings }
  }

  private add(table: UserTable, original: SqlRow): void {
    const row = this.translated(original)
    if (this.isAuthorOfKnownPaper(table, row, original)) return
    const twin = row['deleted_at'] === null ? this.finder.find(table, row) : null
    if (twin) {
      this.sameThings.set(String(row['id']), String(twin['id']))
      this.reconcile(table, twin, original)
      return
    }
    this.context.rows.overwrite(table, String(row['id']), this.fitted(table, row, null))
    if (table in this.added && row['deleted_at'] === null) {
      this.added[table as keyof typeof this.added]++
    }
  }

  /** Two versions of the same row: `mine`, and `original` as it is in the other library. */
  private reconcile(table: UserTable, mine: SqlRow, original: SqlRow): void {
    if (mine['updated_at'] === original['updated_at']) return
    const id = String(mine['id'])
    const adapt = (version: SqlRow): SqlRow =>
      this.fitted(table, { ...this.translated(version), id, created_at: mine['created_at'] }, mine)
    const theirs = adapt(original)
    if (this.finder.clashes(table, theirs)) return

    const myVersions = this.myHistory.versionsOf(table, mine)
    const theirVersions = this.theirHistory.versionsOf(table, original)
    const theirTimes = new Set(theirVersions.map((version) => version['updated_at']))
    const base = myVersions.find((version) => theirTimes.has(version['updated_at']))
    // They have nothing newer than what this library already went on from.
    if (base && base['updated_at'] === original['updated_at']) return

    const { rows, now } = this.context
    // Also when both end up equal, or mine wins: from now on this library knows their version.
    if (base === mine || isSameContent(mine, theirs)) {
      if (!isSameContent(mine, theirs)) this.changed++
      rows.overwrite(table, id, theirs)
      return
    }
    const sides = { mine, theirs, base: base ?? this.defaults(table, mine) }
    const merged = this.combined(table, sides, original)
    if (!isSameContent(mine, merged)) this.changed++
    rows.overwrite(table, id, theirs)
    rows.overwrite(table, id, { ...merged, updated_at: now() })
  }

  private combined(
    table: UserTable,
    sides: { mine: SqlRow; theirs: SqlRow; base: SqlRow },
    original: SqlRow
  ): SqlRow {
    const { mine, theirs, base } = sides
    const newer: Side = mine['updated_at']! >= theirs['updated_at']! ? 'mine' : 'theirs'
    const isOneDeleted = (mine['deleted_at'] === null) !== (theirs['deleted_at'] === null)
    if (isOneDeleted && base['deleted_at'] === null && isAsked(table)) {
      const kept: Side = mine['deleted_at'] === null ? 'mine' : 'theirs'
      const text = (row: SqlRow): string => (row['deleted_at'] === null ? 'Changed' : 'Deleted')
      const conflict = { field: 'Deleted or kept', mine: text(mine), theirs: text(theirs) }
      return this.ask(table, 'deleted_at', sides, conflict, kept) === 'mine' ? mine : theirs
    }
    return mergeRow(sides, COLUMN_GROUPS[table] ?? [], (columns) => {
      const [column] = columns
      if (column === 'file_id' && mine[column] !== theirs[column]) return 'mine'
      const field = fieldLabel(table, column)
      if (field && isBlank(mine[column])) return 'theirs'
      if (field && isBlank(theirs[column])) return 'mine'
      if (column === EXCLUSIVE[table]) return 'mine'
      const isMinor =
        !field ||
        isSameText(mine[column], theirs[column]) ||
        (table === 'papers' && this.isFetched(mine, original, column))
      if (isMinor) return newer
      const { db } = this.context
      const texts = {
        field,
        mine: valueText(db, column, mine[column]),
        theirs: valueText(db, column, theirs[column])
      }
      return this.ask(table, column, sides, texts, newer)
    })
  }

  private ask(
    table: UserTable,
    column: string,
    { mine, theirs }: { mine: SqlRow; theirs: SqlRow },
    texts: Pick<MergeConflict, 'field' | 'mine' | 'theirs'>,
    suggested: Side
  ): Side {
    const id = `${table}/${mine['id']}/${column}`
    this.conflicts.push({
      id,
      item: itemName(this.context.db, table, String(mine['id'])),
      ...texts,
      mineAt: String(mine['updated_at']),
      theirsAt: String(theirs['updated_at']),
      suggested
    })
    return this.input.choices[id] ?? suggested
  }

  private isFetched(mine: SqlRow, original: SqlRow, column: string): boolean {
    return (
      isFetchedValue(this.context.db, mine, column) &&
      isFetchedValue(this.input.theirs, original, column)
    )
  }

  /** A paper both libraries added has its authors already. */
  private isAuthorOfKnownPaper(table: UserTable, row: SqlRow, original: SqlRow): boolean {
    if (table !== 'paper_authors' || row['paper_id'] === original['paper_id']) return false
    const authors = this.context.db.prepare(
      'SELECT 1 FROM paper_authors WHERE paper_id = ? AND deleted_at IS NULL'
    )
    return authors.get(row['paper_id']) !== undefined
  }

  /** The row with ids of this library wherever it refers to something both have. */
  private translated(row: SqlRow): SqlRow {
    const mapped = (value: SqlValue): SqlValue => this.sameThings.get(String(value)) ?? value
    return Object.fromEntries(
      Object.entries(row).map(([column, value]) => {
        if (column.endsWith('_id')) return [column, mapped(value)]
        if (!JSON_WITH_IDS.includes(column)) return [column, value]
        return [column, String(value).replace(/"([^"\\]+)"/g, (_, id) => `"${mapped(id)}"`)]
      })
    )
  }

  /** Adjusts what depends on the rest of this library. `mine` is the row it would replace. */
  private fitted(table: UserTable, row: SqlRow, mine: SqlRow | null): SqlRow {
    const { db } = this.context
    const exclusive = EXCLUSIVE[table]
    if (exclusive && this.isTaken(table, exclusive, row)) {
      return { ...row, [exclusive]: mine?.[exclusive] ?? null }
    }
    if (table === 'collections' && mine && row['parent_id']) {
      const wouldLoop = isInside(db, String(row['parent_id']), String(row['id']))
      return wouldLoop ? { ...row, parent_id: mine['parent_id'] } : row
    }
    if (table === 'files') {
      if (mine) return { ...row, file_name: mine['file_name'] }
      const isPrimary = row['is_primary'] === 1 && !this.hasPrimaryFile(row['paper_id'])
      return {
        ...row,
        file_name: this.freeFileName(String(row['file_name'])),
        is_primary: Number(isPrimary)
      }
    }
    return row
  }

  private isTaken(table: UserTable, column: string, row: SqlRow): boolean {
    if (row[column] === null) return false
    const others = this.context.db.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ? AND id <> ?`)
    return others.get(row[column], row['id']) !== undefined
  }

  private hasPrimaryFile(paperId: SqlValue): boolean {
    const primary = this.context.db.prepare(
      'SELECT 1 FROM files WHERE paper_id = ? AND is_primary = 1 AND deleted_at IS NULL'
    )
    return primary.get(paperId) !== undefined
  }

  private freeFileName(wanted: string): string {
    const isUsed = this.context.db.prepare('SELECT 1 FROM files WHERE file_name = ?')
    for (let copy = 1; ; copy++) {
      const name = copy === 1 ? wanted : wanted.replace(/(\.pdf)?$/i, ` (${copy}).pdf`)
      if (!isUsed.get(name) && !this.input.hasFile(name)) return name
    }
  }

  private myRow(table: UserTable, id: SqlValue): SqlRow | null {
    const row = this.context.db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id)
    return (row as SqlRow | undefined) ?? null
  }

  private theirRows(table: UserTable): SqlRow[] {
    const { theirs } = this.input
    // Collections come after the one they are in, so their parent is already known here.
    const sql =
      table === 'collections'
        ? `WITH RECURSIVE tree (id, depth) AS (
             SELECT id, 0 FROM collections WHERE parent_id IS NULL
             UNION ALL SELECT c.id, depth + 1 FROM collections c JOIN tree ON c.parent_id = tree.id)
           SELECT collections.* FROM collections JOIN tree USING (id) ORDER BY depth, created_at`
        : `SELECT * FROM ${table} ORDER BY created_at`
    return theirs.prepare(sql).all() as SqlRow[]
  }

  /** Without a common past, a row that still has its default says nothing. */
  private defaults(table: UserTable, row: SqlRow): SqlRow {
    const columns = this.context.db
      .prepare('SELECT name, dflt_value AS expression FROM pragma_table_info(?)')
      .all(table) as { name: string; expression: string | null }[]
    const values = columns.map(({ name, expression }) => [
      name,
      expression && this.context.db.prepare(`SELECT ${expression}`).pluck().get()
    ])
    return { ...row, ...Object.fromEntries(values) }
  }
}
