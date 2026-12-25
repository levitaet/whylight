import type { FacetId } from '../../shared/search'
import { QUESTION_STATUS_LABELS, READING_STATUS_LABELS } from '../../shared/reading'

export interface FacetDefinition {
  id: FacetId
  label: string
  /** SQL giving `owner` (the id of a paper or highlight) and each `value` it has. */
  members: string
  /** How a value is shown: SQL giving `value` and `label`, or a function. */
  labels: string | ((value: string) => string)
  /**
   * An item has one value at most, so choosing two means "either". With other facets, choosing two
   * means "both".
   */
  isExclusive: boolean
  order: 'count' | 'newest' | 'label'
}

const live = (table: string): string => `SELECT * FROM ${table} WHERE deleted_at IS NULL`
const names = (table: string): string =>
  `SELECT id AS value, name AS label FROM ${table} WHERE deleted_at IS NULL`

/** A nested tag also counts for the tags above it. */
const TAG_MEMBERS = `
  WITH live_tags AS (${live('tags')}),
  within AS (
    SELECT parent.id AS tag_id, child.id AS child_id FROM live_tags parent
    JOIN live_tags child ON child.id = parent.id
      OR lower(substr(child.name, 1, length(parent.name) + 1)) = lower(parent.name || '/')
  )
  SELECT paper_id AS owner, within.tag_id AS value FROM paper_tags
    JOIN within ON within.child_id = paper_tags.tag_id WHERE deleted_at IS NULL
  UNION
  SELECT highlight_id, within.tag_id FROM highlight_tags
    JOIN within ON within.child_id = highlight_tags.tag_id WHERE deleted_at IS NULL`

/** A paper in a collection is also in the collections around it. */
const COLLECTION_MEMBERS = `
  WITH RECURSIVE within (collection_id, child_id) AS (
    SELECT id, id FROM collections WHERE deleted_at IS NULL
    UNION
    SELECT within.collection_id, c.id FROM collections c
      JOIN within ON c.parent_id = within.child_id WHERE c.deleted_at IS NULL
  )
  SELECT DISTINCT paper_id AS owner, within.collection_id AS value FROM collection_papers
    JOIN within ON within.child_id = collection_papers.collection_id WHERE deleted_at IS NULL`

/** Everything you can filter by. A new filter is one more entry here. */
export const FACETS: readonly FacetDefinition[] = [
  {
    id: 'kind',
    label: 'Kind',
    members: 'SELECT id AS owner, kind_id AS value FROM highlights',
    labels: names('highlight_kinds'),
    isExclusive: true,
    order: 'count'
  },
  {
    id: 'question',
    label: 'Questions',
    members: `SELECT h.id AS owner, h.question_status AS value FROM highlights h
      JOIN highlight_kinds k ON k.id = h.kind_id AND k.is_question = 1
      WHERE h.question_status IS NOT NULL`,
    labels: (value) => QUESTION_STATUS_LABELS[value as keyof typeof QUESTION_STATUS_LABELS],
    isExclusive: true,
    order: 'count'
  },
  {
    id: 'project',
    label: 'Project',
    members: `SELECT paper_id AS owner, project_id AS value FROM project_papers
      WHERE deleted_at IS NULL`,
    labels: names('projects'),
    isExclusive: false,
    order: 'count'
  },
  {
    id: 'collection',
    label: 'Collection',
    members: COLLECTION_MEMBERS,
    labels: names('collections'),
    isExclusive: false,
    order: 'label'
  },
  {
    id: 'tag',
    label: 'Tag',
    members: TAG_MEMBERS,
    labels: names('tags'),
    isExclusive: false,
    order: 'label'
  },
  {
    id: 'status',
    label: 'Reading status',
    members: 'SELECT id AS owner, status AS value FROM papers',
    labels: (value) => READING_STATUS_LABELS[value as keyof typeof READING_STATUS_LABELS],
    isExclusive: true,
    order: 'count'
  },
  {
    id: 'reading',
    label: 'Read-through',
    members: `SELECT h.id AS owner, r.number AS value FROM highlights h
      JOIN read_throughs r ON r.id = h.read_through_id`,
    labels: (value) => `Read-through ${value}`,
    isExclusive: true,
    order: 'label'
  },
  {
    id: 'author',
    label: 'Author',
    members: `SELECT paper_id AS owner, person_id AS value FROM paper_authors
      WHERE deleted_at IS NULL AND person_id IS NOT NULL`,
    labels: names('people'),
    isExclusive: false,
    order: 'count'
  },
  {
    id: 'venue',
    label: 'Venue',
    members: 'SELECT id AS owner, venue_id AS value FROM papers WHERE venue_id IS NOT NULL',
    labels: `SELECT id AS value, coalesce(abbreviation, name) AS label FROM venues
      WHERE deleted_at IS NULL`,
    isExclusive: true,
    order: 'count'
  },
  {
    id: 'year',
    label: 'Year',
    members: 'SELECT id AS owner, year AS value FROM papers WHERE year IS NOT NULL',
    labels: (value) => value,
    isExclusive: true,
    order: 'newest'
  }
]
