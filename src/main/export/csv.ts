import type { MatrixView } from '../../shared/research'

type Cell = MatrixView['rows'][number]['cells'][number]['value']

/** For spreadsheets: comma-separated, with a byte order mark so Excel reads accents correctly. */
export function matrixToCsv({ columns, rows }: MatrixView): string {
  const lines = [
    ['Paper', ...columns.map(({ label }) => label)],
    ...rows.map(({ title, cells }) => [title, ...cells.map(({ value }) => value)])
  ]
  return `\ufeff${lines.map((line) => line.map(encodeCell).join(',')).join('\r\n')}\r\n`
}

function encodeCell(value: Cell): string {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  const text = Array.isArray(value) ? value.join('; ') : value
  // Spreadsheets run text that starts like a formula, and titles come from the internet.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}
