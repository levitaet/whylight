import type { UserTable } from '../../../shared/entities'
import type { ReadDatabase } from '../../commands/command'
import type { SqlRow } from '../../db/row-codec'
import { isFullName } from '../../metadata/names'

interface Identity {
  columns: readonly string[]
  /** The database allows only one such row, so two of them are always the same thing. */
  isUnique?: boolean
}

/** Which rows mean the same thing when each library made its own. */
const IDENTITIES: Partial<Record<UserTable, Identity>> = {
  venues: { columns: ['name'] },
  files: { columns: ['paper_id', 'kind', 'sha256'] },
  field_sources: { columns: ['paper_id', 'field'], isUnique: true },
  metadata_records: { columns: ['paper_id', 'source'] },
  read_throughs: { columns: ['paper_id', 'number'] },
  highlight_kinds: { columns: ['name'] },
  projects: { columns: ['name'] },
  project_papers: { columns: ['project_id', 'paper_id'], isUnique: true },
  collections: { columns: ['name', 'parent_id'] },
  collection_papers: { columns: ['collection_id', 'paper_id'], isUnique: true },
  tags: { columns: ['name'], isUnique: true },
  paper_tags: { columns: ['paper_id', 'tag_id'], isUnique: true },
  highlight_tags: { columns: ['highlight_id', 'tag_id'], isUnique: true },
  custom_fields: { columns: ['name', 'type'] },
  custom_values: { columns: ['paper_id', 'field_id'], isUnique: true },
  link_types: { columns: ['name'] },
  links: { columns: ['type_id', 'from_id', 'to_id'] },
  report_templates: { columns: ['name'] }
}

/** Finds rows of this library that a row of the other one stands for, although their ids differ. */
export class SameThingFinder {
  /** Rows that already have a counterpart. */
  private readonly taken = new Set<string>()

  constructor(
    private readonly mine: ReadDatabase,
    private readonly theirs: ReadDatabase
  ) {}

  /** `row` must already refer to ids of this library. */
  find(table: UserTable, row: SqlRow): SqlRow | null {
    const match = this.candidates(table, row).find(
      ({ id }) => IDENTITIES[table]?.isUnique || !this.isSeparate(table, String(id))
    )
    if (!match) return null
    this.taken.add(String(match['id']))
    return match
  }

  /** Whether another row already has what must be unique about this one. */
  clashes(table: UserTable, row: SqlRow): boolean {
    if (!IDENTITIES[table]?.isUnique || row['deleted_at'] !== null) return false
    return this.candidates(table, row).some(({ id }) => id !== row['id'])
  }

  /** The other library has this very row too, so it keeps the two apart on purpose. */
  private isSeparate(table: UserTable, id: string): boolean {
    if (this.taken.has(id)) return true
    const row = this.theirs.prepare(`SELECT 1 FROM ${table} WHERE id = ? AND deleted_at IS NULL`)
    return row.get(id) !== undefined
  }

  private candidates(table: UserTable, row: SqlRow): SqlRow[] {
    if (table === 'papers') return this.samePapers(row)
    if (table === 'people') return this.samePeople(row)
    const identity = IDENTITIES[table]
    if (!identity) return []
    const conditions = identity.columns.map((column) => `${column} IS ? COLLATE NOCASE`)
    return this.select(
      table,
      conditions.join(' AND '),
      identity.columns.map((column) => row[column])
    )
  }

  private samePapers({ id, doi, arxiv_id }: SqlRow): SqlRow[] {
    const hashes = this.theirs
      .prepare(`SELECT sha256 FROM files WHERE paper_id = ? AND kind = 'paper'`)
      .pluck()
      .all(id) as string[]
    return this.select(
      'papers',
      `(doi = ? OR arxiv_id = ? OR id IN (SELECT paper_id FROM files
         WHERE kind = 'paper' AND deleted_at IS NULL
           AND sha256 IN (SELECT value FROM json_each(?))))`,
      [doi, arxiv_id, JSON.stringify(hashes)]
    )
  }

  private samePeople({ name, orcid }: SqlRow): SqlRow[] {
    // "J. Sun" could be anyone.
    if (!isFullName(String(name))) return []
    return this.select('people', 'name = ? COLLATE NOCASE AND coalesce(orcid = ?, 1)', [
      name,
      orcid
    ])
  }

  private select(table: UserTable, condition: string, values: SqlRow[string][]): SqlRow[] {
    return this.mine
      .prepare(
        `SELECT * FROM ${table} WHERE ${condition} AND deleted_at IS NULL ORDER BY created_at`
      )
      .all(...values) as SqlRow[]
  }
}
