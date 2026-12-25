import type { Database } from 'better-sqlite3'
import type { ItemReference } from '../../../shared/views'
import { PAPER_TITLE } from './papers'

/** Papers and highlights by id, with a label to show. Deleted ones are left out. */
export function describeItems(db: Database, ids: readonly string[]): Map<string, ItemReference> {
  const rows = db
    .prepare(
      `WITH wanted AS (SELECT value AS id FROM json_each(?))
       SELECT 'paper' AS type, p.id, p.id AS paperId, ${PAPER_TITLE} AS label
       FROM papers p WHERE p.deleted_at IS NULL AND p.id IN (SELECT id FROM wanted)
       UNION ALL
       SELECT 'highlight', h.id, h.paper_id,
         coalesce(nullif(h.reason, ''), nullif(h.quote_exact, ''), 'Area on page ' || h.page)
       FROM highlights h JOIN papers p ON p.id = h.paper_id AND p.deleted_at IS NULL
       WHERE h.deleted_at IS NULL AND h.id IN (SELECT id FROM wanted)`
    )
    .all(JSON.stringify(ids)) as ItemReference[]
  return new Map(rows.map((row) => [row.id, row]))
}
