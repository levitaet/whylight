import type { Database } from 'better-sqlite3'
import type { LibraryFile, Paper } from '../../shared/entities'
import type { PaperIds } from '../../shared/identifiers'
import { decodeRow, decodeRows } from '../db/row-codec'

export interface PaperMatch {
  paperId: string
  /** Same text means the same version. Same id can be another version of the work. */
  by: 'fingerprint' | 'doi' | 'arxiv'
}

/** Finds what the library already knows about a PDF. */
export class PaperMatcher {
  constructor(private readonly db: Database) {}

  fileWithHash(sha256: string): LibraryFile | null {
    const row = this.db
      .prepare(
        `SELECT * FROM files WHERE sha256 = ? AND deleted_at IS NULL
         ORDER BY paper_id IS NULL LIMIT 1`
      )
      .get(sha256)
    return row ? decodeRow<LibraryFile>(row) : null
  }

  /** Papers that look like the same work, best evidence first, each paper once. */
  sameWork({ fingerprint, ids }: { fingerprint: string | null; ids: PaperIds }): PaperMatch[] {
    const matches: PaperMatch[] = [
      ...this.papersWhere(
        `id IN (SELECT paper_id FROM files WHERE fingerprint = ? AND deleted_at IS NULL)`,
        fingerprint
      ).map(({ id }) => ({ paperId: id, by: 'fingerprint' as const })),
      ...this.papersWhere('doi = ?', ids.doi).map(({ id }) => ({
        paperId: id,
        by: 'doi' as const
      })),
      ...this.papersWhere('arxiv_id = ?', ids.arxivId).map(({ id }) => ({
        paperId: id,
        by: 'arxiv' as const
      }))
    ]
    const seen = new Set<string>()
    return matches.filter(({ paperId }) => !seen.has(paperId) && seen.add(paperId))
  }

  private papersWhere(condition: string, value: string | null): Paper[] {
    if (value === null) return []
    return decodeRows<Paper>(
      this.db.prepare(`SELECT * FROM papers WHERE ${condition} AND deleted_at IS NULL`).all(value)
    )
  }
}
