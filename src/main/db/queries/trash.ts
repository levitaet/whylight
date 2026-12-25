import type { Database } from 'better-sqlite3'
import type { UserTable } from '../../../shared/entities'
import type { TrashItem } from '../../../shared/views'

interface TrashSource {
  table: UserTable
  label: string
  /** SQL for the text that says where the item belongs. */
  context?: string
  /** Hides items that come back with their parent. */
  onlyIf?: string
}

const FILE_TITLE = `replace(f.original_name, '.pdf', '')`
const PAPER_TITLE = `(SELECT coalesce(p.title, ${FILE_TITLE}, 'Untitled paper') FROM papers p
  LEFT JOIN files f ON f.paper_id = p.id AND f.is_primary = 1 WHERE p.id = item.paper_id LIMIT 1)`
const PAPER_EXISTS = `(paper_id IS NULL OR paper_id IN (SELECT id FROM papers WHERE deleted_at IS NULL))`

/** Join rows such as paper tags are left out: they aren't things a user would look for. */
const SOURCES: TrashSource[] = [
  {
    table: 'papers',
    label: `coalesce(title, (SELECT ${FILE_TITLE} FROM files f WHERE f.paper_id = item.id LIMIT 1), 'Untitled paper')`
  },
  {
    table: 'highlights',
    label: `CASE WHEN quote_exact = '' THEN 'Area on page ' || page ELSE quote_exact END`,
    context: PAPER_TITLE,
    onlyIf: PAPER_EXISTS
  },
  {
    table: 'notes',
    label: `coalesce(nullif(title, ''), nullif(body, ''), 'Empty note')`,
    context: PAPER_TITLE,
    onlyIf: PAPER_EXISTS
  },
  {
    table: 'clips',
    label: `coalesce(nullif(transcription, ''), 'Handwriting on page ' || page)`,
    context: `(SELECT original_name FROM files WHERE id = item.file_id)`,
    onlyIf: `file_id IN (SELECT id FROM files WHERE deleted_at IS NULL AND ${PAPER_EXISTS})`
  },
  { table: 'projects', label: 'name' },
  { table: 'collections', label: 'name' },
  { table: 'tags', label: 'name' },
  { table: 'custom_fields', label: 'name' },
  { table: 'matrices', label: 'name' },
  { table: 'saved_searches', label: 'name' },
  { table: 'report_templates', label: 'name' },
  { table: 'files', label: 'original_name', context: PAPER_TITLE, onlyIf: PAPER_EXISTS }
]

export function listTrash(db: Database): TrashItem[] {
  const queries = SOURCES.map(
    ({ table, label, context = 'NULL', onlyIf = '1' }) =>
      `SELECT '${table}' AS "table", id, ${label} AS label, ${context} AS context, deleted_at AS deletedAt
       FROM ${table} AS item WHERE deleted_at IS NOT NULL AND ${onlyIf}`
  )
  return db.prepare(`${queries.join(' UNION ALL ')} ORDER BY deletedAt DESC`).all() as TrashItem[]
}
