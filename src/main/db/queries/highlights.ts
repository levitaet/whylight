import type { Database } from 'better-sqlite3'
import type { Highlight, HighlightKind } from '../../../shared/entities'
import { decodeRows } from '../row-codec'

export function listHighlights(db: Database, paperId: string): Highlight[] {
  return decodeRows(
    db
      .prepare(
        `SELECT * FROM highlights WHERE paper_id = ? AND deleted_at IS NULL
         ORDER BY page, sort_offset, created_at`
      )
      .all(paperId)
  )
}

export function listHighlightKinds(db: Database): HighlightKind[] {
  return decodeRows(
    db.prepare('SELECT * FROM highlight_kinds WHERE deleted_at IS NULL ORDER BY position').all()
  )
}
