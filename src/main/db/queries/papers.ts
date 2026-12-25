import type { Database } from 'better-sqlite3'
import type {
  FieldSource,
  LibraryFile,
  Paper,
  PaperAuthor,
  ReadThrough,
  Venue
} from '../../../shared/entities'
import type { PaperDetail, PaperSummary } from '../../../shared/views'
import { decodeRow, decodeRows } from '../row-codec'

/** SQL for the title to show for a row `p` of papers. `displayTitle` does the same outside SQL. */
export const PAPER_TITLE = `coalesce(p.title, (SELECT replace(f.original_name, '.pdf', '') FROM files f
  WHERE f.paper_id = p.id ORDER BY f.is_primary DESC LIMIT 1), 'Untitled paper')`

type IsMissing = (fileName: string) => boolean

interface SummaryRow extends Omit<
  PaperSummary,
  'title' | 'hasTitle' | 'authors' | 'kindCounts' | 'needsPdf'
> {
  title: string | null
  originalName: string | null
  fileName: string | null
  authorsJson: string
  kindsJson: string
}

const SUMMARY = `
  SELECT p.id, p.title, p.year, p.created_at, p.status, p.keep_copy, p.metadata_state, p.importance, p.depth,
    coalesce(v.abbreviation, v.name) AS venue,
    f.id AS file_id, f.file_name, f.original_name,
    (SELECT json_group_array(printed_name ORDER BY position) FROM paper_authors
      WHERE paper_id = p.id AND deleted_at IS NULL) AS authors_json,
    (SELECT json_group_object(kind_id, n) FROM (
      SELECT kind_id, count(*) AS n FROM highlights
      WHERE paper_id = p.id AND deleted_at IS NULL GROUP BY kind_id)) AS kinds_json,
    (SELECT count(*) FROM highlights WHERE paper_id = p.id AND deleted_at IS NULL) AS highlight_count,
    (SELECT count(*) FROM highlights WHERE paper_id = p.id AND deleted_at IS NULL
      AND question_status = 'open') AS open_questions,
    (SELECT count(*) FROM highlights WHERE paper_id = p.id AND deleted_at IS NULL
      AND anchor_state = 'orphan') AS orphan_count,
    (SELECT r.updated_at FROM reading_positions r WHERE r.file_id = f.id) AS last_read_at
  FROM papers p
  LEFT JOIN venues v ON v.id = p.venue_id
  LEFT JOIN files f ON f.id = (
    SELECT id FROM files WHERE paper_id = p.id AND kind = 'paper' AND deleted_at IS NULL
    ORDER BY is_primary DESC, created_at DESC LIMIT 1)
  WHERE p.deleted_at IS NULL`

export function listPapers(db: Database, isMissing: IsMissing): PaperSummary[] {
  const rows = decodeRows<SummaryRow>(db.prepare(`${SUMMARY} ORDER BY p.created_at DESC`).all())
  return rows.map(({ originalName, fileName, authorsJson, kindsJson, ...row }) => ({
    ...row,
    title: displayTitle(row.title, originalName),
    hasTitle: row.title !== null,
    authors: JSON.parse(authorsJson),
    kindCounts: JSON.parse(kindsJson),
    needsPdf: fileName === null || isMissing(fileName)
  }))
}

export function getPaper(db: Database, id: string, isMissing: IsMissing): PaperDetail {
  const row = db.prepare('SELECT * FROM papers WHERE id = ?').get(id)
  if (!row) throw new Error('This paper no longer exists')
  const paper = decodeRow<Paper>(row)
  const related = <T>(table: string, order: string): T[] =>
    decodeRows<T>(
      db
        .prepare(
          `SELECT * FROM ${table} WHERE paper_id = ? AND deleted_at IS NULL ORDER BY ${order}`
        )
        .all(id)
    )
  const files = related<LibraryFile>('files', 'is_primary DESC, created_at DESC')
  const venue = paper.venueId && db.prepare('SELECT * FROM venues WHERE id = ?').get(paper.venueId)
  return {
    paper,
    title: displayTitle(paper.title, files.find(({ kind }) => kind === 'paper')?.originalName),
    files: files.map((file) => ({ ...file, isMissing: isMissing(file.fileName) })),
    authors: related<PaperAuthor>('paper_authors', 'position'),
    venue: venue ? decodeRow<Venue>(venue) : null,
    readThroughs: related<ReadThrough>('read_throughs', 'number'),
    fieldSources: related<FieldSource>('field_sources', 'field')
  }
}

export function displayTitle(
  title: string | null,
  originalName: string | null | undefined
): string {
  return title ?? originalName?.replace(/\.pdf$/i, '') ?? 'Untitled paper'
}
