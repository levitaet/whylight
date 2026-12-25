import type { Database } from 'better-sqlite3'
import type {
  Collection,
  CustomField,
  CustomValue,
  Note,
  Project,
  ReportTemplate,
  SavedSearch,
  Tag
} from '../../../shared/entities'
import type {
  CollectionSummary,
  Memberships,
  PaperExtras,
  ProjectSummary,
  TagSummary
} from '../../../shared/views'
import { decodeRow, decodeRows } from '../row-codec'

const LIVE_PAPERS = 'SELECT id FROM papers WHERE deleted_at IS NULL'

export function listProjects(db: Database): ProjectSummary[] {
  return decodeRows(
    db
      .prepare(
        `SELECT p.*,
           (SELECT count(*) FROM project_papers j WHERE j.project_id = p.id
             AND j.deleted_at IS NULL AND j.paper_id IN (${LIVE_PAPERS})) AS paper_count,
           (SELECT count(*) FROM highlights h
             JOIN project_papers j ON j.paper_id = h.paper_id AND j.deleted_at IS NULL
             WHERE j.project_id = p.id AND h.deleted_at IS NULL AND h.question_status = 'open'
               AND h.paper_id IN (${LIVE_PAPERS})) AS open_questions
         FROM projects p WHERE p.deleted_at IS NULL
         ORDER BY p.status, p.name COLLATE NOCASE`
      )
      .all()
  )
}

export function getProject(db: Database, id: string): { project: Project; paperIds: string[] } {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id)
  if (!row) throw new Error('This project no longer exists')
  return {
    project: decodeRow<Project>(row),
    paperIds: db
      .prepare('SELECT paper_id FROM project_papers WHERE project_id = ? AND deleted_at IS NULL')
      .pluck()
      .all(id) as string[]
  }
}

export function listCollections(db: Database): CollectionSummary[] {
  const rows = decodeRows<Collection & { paperIds: string }>(
    db
      .prepare(
        `SELECT c.*, (SELECT json_group_array(paper_id) FROM collection_papers j
           WHERE j.collection_id = c.id AND j.deleted_at IS NULL
             AND j.paper_id IN (${LIVE_PAPERS})) AS paper_ids
         FROM collections c WHERE c.deleted_at IS NULL ORDER BY c.name COLLATE NOCASE`
      )
      .all()
  )
  return rows.map((row) => ({ ...row, paperIds: JSON.parse(row.paperIds) as string[] }))
}

export function listTags(db: Database): TagSummary[] {
  return decodeRows<Tag & { paperCount: number; highlightCount: number }>(
    db
      .prepare(
        `SELECT t.*,
           (SELECT count(*) FROM paper_tags WHERE tag_id = t.id AND deleted_at IS NULL
             AND paper_id IN (${LIVE_PAPERS})) AS paper_count,
           (SELECT count(*) FROM highlight_tags j JOIN highlights h ON h.id = j.highlight_id
             WHERE j.tag_id = t.id AND j.deleted_at IS NULL AND h.deleted_at IS NULL
               AND h.paper_id IN (${LIVE_PAPERS})) AS highlight_count
         FROM tags t WHERE t.deleted_at IS NULL ORDER BY t.name COLLATE NOCASE`
      )
      .all()
  )
}

export function listCustomFields(db: Database): CustomField[] {
  return decodeRows(
    db
      .prepare('SELECT * FROM custom_fields WHERE deleted_at IS NULL ORDER BY position, created_at')
      .all()
  )
}

export function listSavedSearches(db: Database): SavedSearch[] {
  return decodeRows(
    db
      .prepare('SELECT * FROM saved_searches WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE')
      .all()
  )
}

/** How many of the given papers are in each project and collection, and have each tag. */
export function getMemberships(db: Database, paperIds: readonly string[]): Memberships {
  const count = (table: string, group: string): Record<string, number> =>
    Object.fromEntries(
      db
        .prepare(
          `SELECT ${group}, count(*) FROM ${table}
           WHERE deleted_at IS NULL AND paper_id IN (SELECT value FROM json_each(?))
           GROUP BY ${group}`
        )
        .raw()
        .all(JSON.stringify(paperIds)) as [string, number][]
    )
  return {
    projects: count('project_papers', 'project_id'),
    collections: count('collection_papers', 'collection_id'),
    tags: count('paper_tags', 'tag_id')
  }
}

export function getPaperExtras(db: Database, paperId: string): PaperExtras {
  const ofPaper = <T>(table: string): T[] =>
    decodeRows<T>(
      db
        .prepare(
          `SELECT * FROM ${table} WHERE paper_id = ? AND deleted_at IS NULL ORDER BY created_at`
        )
        .all(paperId)
    )
  return { values: ofPaper<CustomValue>('custom_values'), notes: ofPaper<Note>('notes') }
}

export function listReportTemplates(db: Database): ReportTemplate[] {
  return decodeRows(
    db
      .prepare(
        'SELECT * FROM report_templates WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE'
      )
      .all()
  )
}
