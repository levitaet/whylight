import type { Database } from 'better-sqlite3'

interface MissingText {
  id: string
  fileName: string
  originalName: string
}

/** Text of each PDF page. Derived data: triggers index it, and it can always be extracted again. */
export class PageTextStore {
  constructor(private readonly db: Database) {}

  save(fileId: string, pages: readonly string[]): void {
    const insert = this.db.prepare('INSERT INTO page_texts (file_id, page, text) VALUES (?, ?, ?)')
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM page_texts WHERE file_id = ?').run(fileId)
      pages.forEach((text, index) => {
        if (text !== '') insert.run(fileId, index + 1, text)
      })
    })()
  }

  /** Files whose text should be indexed but isn't: after a restore, or after redoing an import. */
  missing(): MissingText[] {
    return this.db
      .prepare(
        `SELECT id, file_name AS fileName, original_name AS originalName FROM files
         WHERE has_text = 1 AND deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM page_texts WHERE file_id = files.id)`
      )
      .all() as MissingText[]
  }
}
