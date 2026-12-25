import type { SqlRow, SqlValue } from '../../db/row-codec'

export interface RowSides {
  mine: SqlRow
  theirs: SqlRow
  /** The last state both had. */
  base: SqlRow
}

/** Columns that only make sense together, such as a quote and where it is. */
export type ColumnGroup = readonly string[]

const BOOKKEEPING = new Set(['id', 'created_at', 'updated_at'])

export const isSameContent = (a: SqlRow, b: SqlRow): boolean =>
  Object.keys(a).every((column) => BOOKKEEPING.has(column) || a[column] === b[column])

/**
 * Combines two versions of a row. What only one side changed is taken from that side. `settle`
 * decides about the rest.
 */
export function mergeRow(
  { mine, theirs, base }: RowSides,
  groups: readonly ColumnGroup[],
  settle: (columns: ColumnGroup) => 'mine' | 'theirs'
): SqlRow {
  const grouped = new Set(groups.flat())
  const single = Object.keys(mine)
    .filter((column) => !BOOKKEEPING.has(column) && !grouped.has(column))
    .map((column) => [column])
  const merged = { ...mine }
  for (const columns of [...groups, ...single]) {
    const isSame = (a: SqlRow, b: SqlRow): boolean =>
      columns.every((column) => a[column] === b[column])
    if (isSame(mine, theirs) || isSame(theirs, base)) continue
    if (isSame(mine, base) || settle(columns) === 'theirs') {
      for (const column of columns) merged[column] = theirs[column]
    }
  }
  return merged
}

/** Same words, whatever the capitals. */
export const isSameText = (a: SqlValue, b: SqlValue): boolean =>
  String(a).toLowerCase() === String(b).toLowerCase()

export const isBlank = (value: SqlValue): boolean => value === null || value === ''
