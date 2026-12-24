import type { UserTable } from '../../shared/entities'

/** User tables, parents before children, so rows can be inserted in this order. */
export const USER_TABLES = [
  'venues',
  'people',
  'papers',
  'files',
  'paper_authors',
  'field_sources',
  'metadata_records',
  'read_throughs',
  'highlight_kinds',
  'highlights',
  'projects',
  'notes',
  'project_papers',
  'collections',
  'collection_papers',
  'tags',
  'paper_tags',
  'highlight_tags',
  'custom_fields',
  'custom_values',
  'link_types',
  'links',
  'saved_searches',
  'matrices',
  'clips',
  'clip_placements',
  'report_templates'
] as const satisfies readonly UserTable[]

export function isUserTable(name: string): name is UserTable {
  return (USER_TABLES as readonly string[]).includes(name)
}
