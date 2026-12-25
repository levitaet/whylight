import type { Database } from 'better-sqlite3'
import type { Clip, LibraryFile } from '../../../shared/entities'
import type { ClipView } from '../../../shared/research'
import { decodeRow, decodeRows } from '../row-codec'

/**
 * Clips from a paper's handwritten notes. One whose highlights are all deleted counts as an extra
 * note, so it never goes out of sight.
 */
export function listClips(db: Database, paperId: string): ClipView[] {
  const clips = decodeRows<Clip & { places: string; notes: number }>(
    db
      .prepare(
        `SELECT c.*,
           json_group_array(h.id) FILTER (WHERE h.id IS NOT NULL) AS places,
           max(j.id IS NOT NULL AND j.highlight_id IS NULL) AS notes
         FROM clips c
         JOIN files f ON f.id = c.file_id AND f.deleted_at IS NULL
         LEFT JOIN clip_placements j ON j.clip_id = c.id AND j.deleted_at IS NULL
         LEFT JOIN highlights h ON h.id = j.highlight_id AND h.deleted_at IS NULL
         WHERE f.paper_id = ? AND c.deleted_at IS NULL
         GROUP BY c.id ORDER BY c.file_id, c.page, c.created_at`
      )
      .all(paperId)
  )
  return clips.map(({ places, notes, ...clip }) => {
    const highlightIds = JSON.parse(places) as string[]
    return { ...clip, highlightIds, isInExtraNotes: notes === 1 || highlightIds.length === 0 }
  })
}

export function getFile(db: Database, id: string): LibraryFile {
  const row = db.prepare('SELECT * FROM files WHERE id = ? AND deleted_at IS NULL').get(id)
  if (!row) throw new Error('This PDF is no longer in the library')
  return decodeRow(row)
}
