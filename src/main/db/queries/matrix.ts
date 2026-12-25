import type { Database } from 'better-sqlite3'
import type {
  CustomField,
  CustomValue,
  Matrix,
  MatrixColumn,
  SavedSearch
} from '../../../shared/entities'
import { READING_STATUS_LABELS } from '../../../shared/reading'
import {
  PAPER_COLUMNS,
  type MatrixCell,
  type MatrixColumnView,
  type MatrixView,
  type PaperColumnId
} from '../../../shared/research'
import type { SearchQuery } from '../../../shared/search'
import type { PaperSummary } from '../../../shared/views'
import { decodeRow, decodeRows } from '../row-codec'
import { listCustomFields } from './organize'
import { listPapers } from './papers'

type FindPapers = (query: SearchQuery) => string[]

interface PaperFacts {
  id: string
  abstract: string | null
  keywords: string | null
  doi: string | null
  citationCount: number | null
  takeaway: string | null
}

type Column = MatrixColumnView & { cellOf: (paper: PaperSummary) => MatrixCell }

export function listMatrices(db: Database): Matrix[] {
  return decodeRows(
    db.prepare('SELECT * FROM matrices WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE').all()
  )
}

/** A comparison with its papers and cells filled in. `findPapers` answers saved searches. */
export function getMatrix(db: Database, id: string, findPapers: FindPapers): MatrixView {
  const row = db.prepare('SELECT * FROM matrices WHERE id = ?').get(id)
  if (!row) throw new Error('This comparison no longer exists')
  const matrix = decodeRow<Matrix>(row)
  const ids = paperIdsOf(db, matrix, findPapers)
  const papers = listPapers(db, () => false).filter((paper) => ids?.has(paper.id) ?? true)
  const columns = describeColumns(db, matrix.columns)
  return {
    matrix,
    columns: columns.map(({ key, label, field }) => ({ key, label, field })),
    rows: papers
      .toSorted((a, b) => a.title.localeCompare(b.title))
      .map((paper) => ({
        paperId: paper.id,
        title: paper.title,
        cells: columns.map(({ cellOf }) => cellOf(paper))
      }))
  }
}

/** Null means every paper. */
function paperIdsOf(
  db: Database,
  { paperSource: source }: Matrix,
  findPapers: FindPapers
): Set<string> | null {
  if (source.type === 'all') return null
  if (source.type === 'search') {
    const row = db.prepare('SELECT * FROM saved_searches WHERE id = ?').get(source.id)
    return new Set(row ? findPapers(decodeRow<SavedSearch>(row).query) : [])
  }
  const sql =
    source.type === 'project'
      ? 'SELECT paper_id FROM project_papers WHERE project_id = ? AND deleted_at IS NULL'
      : `WITH RECURSIVE inside (id) AS (
           SELECT ? UNION SELECT c.id FROM collections c JOIN inside ON c.parent_id = inside.id
           WHERE c.deleted_at IS NULL)
         SELECT paper_id FROM collection_papers
         WHERE collection_id IN (SELECT id FROM inside) AND deleted_at IS NULL`
  return new Set(db.prepare(sql).pluck().all(source.id) as string[])
}

function describeColumns(db: Database, columns: readonly MatrixColumn[]): Column[] {
  const fields = new Map(listCustomFields(db).map((field) => [field.id, field]))
  const facts = loadFacts(db)
  return columns.flatMap((column): Column[] => {
    if (column.type === 'custom') {
      const field = fields.get(column.fieldId)
      return field ? [customColumn(db, field)] : []
    }
    if (!Object.hasOwn(PAPER_COLUMNS, column.field)) return []
    const valueOf = PAPER_VALUES[column.field]
    return [
      {
        key: column.field,
        label: PAPER_COLUMNS[column.field],
        field: null,
        cellOf: (paper) => ({ value: valueOf(paper, facts.get(paper.id)!), highlight: null })
      }
    ]
  })
}

const PAPER_VALUES: Record<
  PaperColumnId,
  (paper: PaperSummary, facts: PaperFacts) => string | number | null
> = {
  authors: ({ authors }) => authors.join(', ') || null,
  year: ({ year }) => year,
  venue: ({ venue }) => venue,
  status: ({ status }) => READING_STATUS_LABELS[status],
  takeaway: (_, { takeaway }) => takeaway,
  abstract: (_, { abstract }) => abstract,
  keywords: (_, { keywords }) => keywords,
  citations: (_, { citationCount }) => citationCount,
  highlights: ({ highlightCount }) => highlightCount,
  openQuestions: ({ openQuestions }) => openQuestions,
  doi: (_, { doi }) => doi
}

function loadFacts(db: Database): Map<string, PaperFacts> {
  const rows = decodeRows<PaperFacts>(
    db
      .prepare(
        `SELECT p.id, p.abstract, p.keywords, p.doi, p.citation_count,
           (SELECT group_concat(takeaway, char(10) ORDER BY number) FROM read_throughs
             WHERE paper_id = p.id AND deleted_at IS NULL) AS takeaway
         FROM papers p WHERE p.deleted_at IS NULL`
      )
      .all()
  )
  return new Map(rows.map((row) => [row.id, row]))
}

function customColumn(db: Database, field: CustomField): Column {
  const rows = decodeRows<CustomValue & { page: number | null }>(
    db
      .prepare(
        `SELECT v.*, h.page FROM custom_values v
         LEFT JOIN highlights h ON h.id = v.highlight_id AND h.deleted_at IS NULL
         WHERE v.field_id = ? AND v.deleted_at IS NULL`
      )
      .all(field.id)
  )
  const cells = new Map(
    rows.map(({ paperId, value, highlightId, page }) => [
      paperId,
      { value, highlight: highlightId && page !== null ? { id: highlightId, page } : null }
    ])
  )
  return {
    key: field.id,
    label: field.name,
    field,
    cellOf: ({ id }) => cells.get(id) ?? { value: null, highlight: null }
  }
}
