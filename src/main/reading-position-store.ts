import type { Database } from 'better-sqlite3'
import type { ReadingPosition } from '../shared/views'

export class ReadingPositionStore {
  constructor(private readonly db: Database) {}

  get(fileId: string): ReadingPosition | null {
    const row = this.db
      .prepare('SELECT page, top, scale FROM reading_positions WHERE file_id = ?')
      .get(fileId)
    return (row as ReadingPosition | undefined) ?? null
  }

  save(fileId: string, { page, top, scale }: ReadingPosition): void {
    this.db
      .prepare(
        `INSERT INTO reading_positions (file_id, page, top, scale, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (file_id) DO UPDATE SET page = excluded.page, top = excluded.top,
           scale = excluded.scale, updated_at = excluded.updated_at`
      )
      .run(fileId, page, top, scale, new Date().toISOString())
  }
}
