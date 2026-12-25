import type { UserTable } from '../../../shared/entities'
import { BIB_FIELDS, type BibField } from '../../../shared/metadata'
import type { ReadDatabase } from '../../commands/command'
import { PAPER_TITLE } from '../../db/queries/papers'
import { camelCase, type SqlRow, type SqlValue } from '../../db/row-codec'

/**
 * What the user wrote or decided, and so what they settle when both libraries changed it. In all
 * other columns the newer value wins.
 */
const FIELDS: Partial<Record<UserTable, Record<string, string>>> = {
  papers: {
    title: 'Title',
    abstract: 'Abstract',
    year: 'Year',
    doi: 'DOI',
    arxiv_id: 'arXiv id',
    pages: 'Pages',
    volume: 'Volume',
    issue: 'Issue',
    publisher: 'Publisher',
    status: 'Status',
    status_reason: 'Why this status',
    depth: 'Depth',
    importance: 'Importance',
    found_via: 'Found via',
    recommended_by: 'Recommended by',
    why_now: 'Why now',
    historical_context: 'Historical context'
  },
  read_throughs: {
    name: 'Name',
    purpose: 'Purpose',
    depth: 'Depth',
    takeaway: 'Takeaway',
    cite_for: 'Cite it for',
    next_steps: 'Next steps'
  },
  highlights: {
    kind_id: 'Kind',
    reason: 'Reason',
    paraphrase: 'In your words',
    transcription: 'Transcription',
    importance: 'Importance',
    question_status: 'Question',
    answer: 'Answer'
  },
  notes: { title: 'Title', body: 'Note' },
  people: { name: 'Name', notes: 'Notes' },
  venues: { name: 'Name', notes: 'Notes' },
  projects: { name: 'Name', description: 'Description', status: 'Status', deadline: 'Deadline' },
  project_papers: { role: 'Role', note: 'Note' },
  collections: { name: 'Name' },
  collection_papers: { note: 'Note' },
  tags: { name: 'Name' },
  highlight_kinds: { name: 'Name', hint: 'Hint' },
  custom_fields: { name: 'Name' },
  custom_values: { value: 'Value' },
  link_types: { name: 'Name' },
  links: { note: 'Note' },
  matrices: { name: 'Name' },
  saved_searches: { name: 'Name' },
  clips: { transcription: 'Transcription' },
  report_templates: { name: 'Name', body: 'Template' }
}

/** Null when the newer value simply wins. */
export const fieldLabel = (table: UserTable, column: string): string | null =>
  FIELDS[table]?.[column] ?? null

/** Deleting these is a decision worth asking about. */
export const isAsked = (table: UserTable): boolean => table in FIELDS

const PAPER_OF_ROW = `(SELECT ${PAPER_TITLE} FROM papers p WHERE p.id = item.paper_id)`

/** SQL for the name of a row, where that isn't simply its name. */
const NAMES: Partial<Record<UserTable, string>> = {
  papers: `(SELECT ${PAPER_TITLE} FROM papers p WHERE p.id = item.id)`,
  read_throughs: `coalesce(name, 'Read-through ' || number) || ' of ' || ${PAPER_OF_ROW}`,
  highlights: `CASE quote_exact WHEN '' THEN 'Area on page ' || page ELSE quote_exact END`,
  notes: `coalesce(nullif(title, ''), 'Note')`,
  project_papers: `${PAPER_OF_ROW} || ' in ' || (SELECT name FROM projects WHERE id = project_id)`,
  collection_papers: `${PAPER_OF_ROW} || ' in ' || (SELECT name FROM collections WHERE id = collection_id)`,
  custom_values: `(SELECT name FROM custom_fields WHERE id = field_id) || ' of ' || ${PAPER_OF_ROW}`,
  links: `'Link: ' || (SELECT name FROM link_types WHERE id = type_id)`,
  clips: `'Handwriting on page ' || page`
}

export function itemName(db: ReadDatabase, table: UserTable, id: string): string {
  const name = db.prepare(`SELECT ${NAMES[table] ?? 'name'} FROM ${table} AS item WHERE id = ?`)
  return String(name.pluck().get(id) ?? 'Item')
}

export function valueText(db: ReadDatabase, column: string, value: SqlValue): string {
  if (value === null || value === '') return ''
  if (column === 'kind_id') {
    return String(db.prepare('SELECT name FROM highlight_kinds WHERE id = ?').pluck().get(value))
  }
  if (column === 'value') return [JSON.parse(String(value))].flat().join(', ')
  return String(value).replaceAll('_', column.endsWith('status') ? ' ' : '_')
}

/**
 * Bibliographic values mostly come from the metadata sources, which often differ a little. They
 * matter only when somebody typed or locked them.
 */
export function isFetchedValue(db: ReadDatabase, paper: SqlRow, column: string): boolean {
  const field = camelCase(column)
  if (!BIB_FIELDS.includes(field as BibField)) return false
  const locked = db.prepare(
    'SELECT 1 FROM field_sources WHERE paper_id = ? AND field = ? AND locked = 1 AND deleted_at IS NULL'
  )
  return locked.get(paper['id'], field) === undefined
}
