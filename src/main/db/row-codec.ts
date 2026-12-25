/** Translates between SQLite rows (snake_case, JSON text, 0/1) and entities (camelCase, typed). */

export type SqlValue = string | number | bigint | Buffer | null
export type SqlRow = Record<string, SqlValue>

/** Column names mean the same thing in every table, so encoding depends on the name alone. */
const JSON_COLUMNS = new Set([
  'aliases',
  'anchors',
  'columns',
  'name_variants',
  'options',
  'paper_source',
  'payload',
  'query',
  'raw',
  'rect',
  'value'
])

const BOOLEAN_COLUMNS = new Set([
  'has_text',
  'is_corresponding',
  'is_equal_contribution',
  'is_primary',
  'is_question',
  'is_retired',
  'keep_copy',
  'locked',
  'show_badge'
])

export const camelCase = (name: string): string =>
  name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

const snakeCase = (name: string): string =>
  name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

function decodeValue(column: string, value: SqlValue): unknown {
  if (value === null) return null
  if (JSON_COLUMNS.has(column)) return JSON.parse(String(value))
  if (BOOLEAN_COLUMNS.has(column)) return value === 1
  return value
}

export function decodeRow<T>(row: unknown): T {
  const entity: Record<string, unknown> = {}
  for (const [column, value] of Object.entries(row as SqlRow)) {
    entity[camelCase(column)] = decodeValue(column, value)
  }
  return entity as T
}

export function decodeRows<T>(rows: unknown[]): T[] {
  return rows.map((row) => decodeRow<T>(row))
}

function encodeValue(column: string, value: unknown): SqlValue {
  if (value === null || value === undefined) return null
  if (JSON_COLUMNS.has(column)) return JSON.stringify(value)
  if (typeof value === 'boolean') return value ? 1 : 0
  return value as SqlValue
}

/** Fields set to `undefined` are left out, so a patch only touches what it names. */
export function encodeRow(entity: object): SqlRow {
  const row: SqlRow = {}
  for (const [field, value] of Object.entries(entity)) {
    if (value === undefined) continue
    const column = snakeCase(field)
    row[column] = encodeValue(column, value)
  }
  return row
}
