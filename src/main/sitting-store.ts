import type { Database } from 'better-sqlite3'
import type { Sitting } from '../shared/views'

const MIN_SECONDS = 20

/** When and how long each paper was read. Recorded by the app, so not part of undo. */
export class SittingStore {
  constructor(private readonly db: Database) {}

  /** Called again and again while a sitting lasts, so a crash loses little. */
  save(sitting: Sitting): void {
    // Opening a paper by mistake isn't reading it.
    if (sitting.activeSeconds < MIN_SECONDS) return
    this.db
      .prepare(
        `INSERT INTO sittings (id, paper_id, read_through_id, started_at, ended_at, active_seconds,
           first_page, last_page)
         VALUES (@id, @paperId, @readThroughId, @startedAt, @endedAt, @activeSeconds, @firstPage,
           @lastPage)
         ON CONFLICT (id) DO UPDATE SET ended_at = excluded.ended_at,
           active_seconds = excluded.active_seconds, first_page = excluded.first_page,
           last_page = excluded.last_page`
      )
      .run(sitting)
  }

  list(paperId: string): Sitting[] {
    return this.db
      .prepare(
        `SELECT id, paper_id AS paperId, read_through_id AS readThroughId, started_at AS startedAt,
           ended_at AS endedAt, active_seconds AS activeSeconds, first_page AS firstPage,
           last_page AS lastPage
         FROM sittings WHERE paper_id = ? ORDER BY started_at DESC`
      )
      .all(paperId) as Sitting[]
  }
}
