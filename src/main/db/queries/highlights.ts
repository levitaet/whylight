import type { Database } from 'better-sqlite3'
import type { Highlight, HighlightKind, LinkEndType } from '../../../shared/entities'
import type { HighlightExtras, HighlightInPaper } from '../../../shared/views'
import { decodeRows } from '../row-codec'
import { PAPER_TITLE } from './papers'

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

export function listProjectHighlights(db: Database, projectId: string): HighlightInPaper[] {
  return decodeRows(
    db
      .prepare(
        `SELECT h.*, ${PAPER_TITLE} AS paper_title FROM highlights h
         JOIN papers p ON p.id = h.paper_id AND p.deleted_at IS NULL
         JOIN project_papers j ON j.paper_id = p.id AND j.deleted_at IS NULL
         WHERE j.project_id = ? AND h.deleted_at IS NULL
         ORDER BY paper_title, h.page, h.sort_offset, h.created_at`
      )
      .all(projectId)
  )
}

export function listHighlightKinds(db: Database): HighlightKind[] {
  return decodeRows(
    db.prepare('SELECT * FROM highlight_kinds WHERE deleted_at IS NULL ORDER BY position').all()
  )
}

/** Tags and answers of the highlights in a paper. Highlights with neither are left out. */
export function listHighlightExtras(
  db: Database,
  paperId: string
): Record<string, HighlightExtras> {
  const extras: Record<string, HighlightExtras> = {}
  const extrasOf = (id: string): HighlightExtras => (extras[id] ??= { tags: [], answeredBy: null })

  const tags = db
    .prepare(
      `SELECT j.highlight_id AS id, t.name FROM highlight_tags j
       JOIN tags t ON t.id = j.tag_id AND t.deleted_at IS NULL
       JOIN highlights h ON h.id = j.highlight_id
       WHERE h.paper_id = ? AND j.deleted_at IS NULL ORDER BY t.name COLLATE NOCASE`
    )
    .all(paperId) as { id: string; name: string }[]
  for (const { id, name } of tags) extrasOf(id).tags.push(name)

  const answers = db
    .prepare(
      `SELECT l.to_id AS id, l.from_type AS type, l.from_id AS answerId, a.paper_id AS answerPaperId,
         CASE l.from_type WHEN 'highlight' THEN a.quote_exact ELSE
           (SELECT ${PAPER_TITLE} FROM papers p WHERE p.id = l.from_id) END AS label
       FROM links l
       JOIN highlights h ON h.id = l.to_id AND h.paper_id = ?
       LEFT JOIN highlights a ON l.from_type = 'highlight' AND a.id = l.from_id
       WHERE l.type_id = 'link-answers' AND l.to_type = 'highlight' AND l.deleted_at IS NULL`
    )
    .all(paperId) as {
    id: string
    type: LinkEndType
    answerId: string
    answerPaperId: string | null
    label: string
  }[]
  for (const { id, type, answerId, answerPaperId, label } of answers) {
    extrasOf(id).answeredBy = { type, id: answerId, paperId: answerPaperId ?? answerId, label }
  }
  return extras
}
