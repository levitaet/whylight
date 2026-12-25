import type { Database } from 'better-sqlite3'

/**
 * Takes over reading times and the place where each PDF was left. These aren't commands, so undoing a
 * merge doesn't go through them: they disappear with the papers it takes back.
 */
export function mergeReadingState(
  mine: Database,
  theirs: Database,
  sameThings: ReadonlyMap<string, string>
): void {
  const mapped = (id: unknown): unknown => sameThings.get(String(id)) ?? id
  const rowsOf = (table: string): Record<string, unknown>[] =>
    theirs.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[]

  const addSitting = mine.prepare(
    `INSERT INTO sittings (id, paper_id, read_through_id, started_at, ended_at, active_seconds,
       first_page, last_page)
     VALUES (@id, @paper_id, @read_through_id, @started_at, @ended_at, @active_seconds,
       @first_page, @last_page)
     ON CONFLICT (id) DO NOTHING`
  )
  const savePosition = mine.prepare(
    `INSERT INTO reading_positions (file_id, page, top, scale, updated_at)
     VALUES (@file_id, @page, @top, @scale, @updated_at)
     ON CONFLICT (file_id) DO UPDATE SET page = excluded.page, top = excluded.top,
       scale = excluded.scale, updated_at = excluded.updated_at
     WHERE excluded.updated_at > updated_at`
  )
  mine.transaction(() => {
    for (const row of rowsOf('sittings')) {
      const read_through_id = row['read_through_id'] && mapped(row['read_through_id'])
      addSitting.run({ ...row, paper_id: mapped(row['paper_id']), read_through_id })
    }
    for (const row of rowsOf('reading_positions')) {
      savePosition.run({ ...row, file_id: mapped(row['file_id']) })
    }
  })()
}
