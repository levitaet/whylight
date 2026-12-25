import type { Database } from 'better-sqlite3'
import type { FileKind } from '../../shared/entities'
import { MATCH_END, MATCH_START } from './excerpt'

export type DocType = 'paper' | 'author' | 'highlight' | 'note' | 'clip'

export interface DocMatch {
  type: DocType
  id: string
  paperId: string
  rank: number
}

export interface PageMatch {
  rowId: number
  fileId: string
  paperId: string
  page: number
  isHandwritten: boolean
  rank: number
}

interface MarkedDoc extends Omit<DocMatch, 'rank'> {
  title: string
  body: string
}

/** Clips outlive the PDF of notes they come from, so that it can be restored. */
const IS_NOT_FROM_REMOVED_NOTES = `(d.entity_type <> 'clip' OR EXISTS (
  SELECT 1 FROM clips c JOIN files f ON f.id = c.file_id AND f.deleted_at IS NULL
  WHERE c.id = d.entity_id))`

/** Reads the full-text indexes. Triggers in the schema keep them up to date. */
export class TextIndex {
  constructor(private readonly db: Database) {}

  /** What you wrote, and titles and authors. */
  docs(expression: string): DocMatch[] {
    return this.db
      .prepare(
        `SELECT d.entity_type AS type, d.entity_id AS id, d.paper_id AS paperId, rank
         FROM search_docs_fts JOIN search_docs d ON d.id = search_docs_fts.rowid
         WHERE search_docs_fts MATCH ? AND d.paper_id IS NOT NULL AND ${IS_NOT_FROM_REMOVED_NOTES}`
      )
      .all(expression) as DocMatch[]
  }

  /** Pages of the current PDF of each paper, and of handwritten notes. */
  pages(expression: string): PageMatch[] {
    const rows = this.db
      .prepare(
        `SELECT t.id AS rowId, t.file_id AS fileId, f.paper_id AS paperId, t.page, f.kind, rank
         FROM page_texts_fts
         JOIN page_texts t ON t.id = page_texts_fts.rowid
         JOIN files f ON f.id = t.file_id
         WHERE page_texts_fts MATCH ? AND f.deleted_at IS NULL AND f.paper_id IS NOT NULL
           AND (f.is_primary = 1 OR f.kind <> 'paper')`
      )
      .all(expression) as (Omit<PageMatch, 'isHandwritten'> & { kind: FileKind })[]
    return rows.map(({ kind, ...row }) => ({ ...row, isHandwritten: kind === 'notes' }))
  }

  /** The same docs with every match marked. */
  markedDocs(expression: string, paperIds: readonly string[]): MarkedDoc[] {
    return this.db
      .prepare(
        `SELECT d.entity_type AS type, d.entity_id AS id, d.paper_id AS paperId,
           highlight(search_docs_fts, 0, @start, @end) AS title,
           highlight(search_docs_fts, 1, @start, @end) AS body
         FROM search_docs_fts JOIN search_docs d ON d.id = search_docs_fts.rowid
         WHERE search_docs_fts MATCH @expression
           AND d.paper_id IN (SELECT value FROM json_each(@paperIds))`
      )
      .all({ expression, paperIds: JSON.stringify(paperIds), ...MARKS }) as MarkedDoc[]
  }

  markedPages(expression: string, rowIds: readonly number[]): Map<number, string> {
    const rows = this.db
      .prepare(
        `SELECT rowid, highlight(page_texts_fts, 0, @start, @end) FROM page_texts_fts
         WHERE page_texts_fts MATCH @expression
           AND rowid IN (SELECT value FROM json_each(@rowIds))`
      )
      .raw()
      .all({ expression, rowIds: JSON.stringify(rowIds), ...MARKS })
    return new Map(rows as [number, string][])
  }
}

const MARKS = { start: MATCH_START, end: MATCH_END }
