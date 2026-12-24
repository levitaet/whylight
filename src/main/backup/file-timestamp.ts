/** Local time, in a form Windows allows in file names: 2026-12-24 20.15.00. */
export function fileTimestamp(date = new Date()): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.')
}
