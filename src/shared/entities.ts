import type { PaperColumnId } from './research'
import type { SearchQuery } from './search'

/** Columns every user-data table has. */
export interface Entity {
  id: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export type ReadingStatus = 'inbox' | 'to_read' | 'reading' | 'read' | 'revisit' | 'set_aside'
export type ReadingDepth = 'glanced' | 'skimmed' | 'read' | 'studied' | 'reproduced'
export type MetadataState =
  'pending' | 'found' | 'needs_review' | 'not_found' | 'kept_empty' | 'unavailable'
export type AuthorOrder =
  'contribution' | 'contribution_senior_last' | 'alphabetical' | 'equal_first' | 'unknown'

export interface Paper extends Entity {
  /** Null until metadata is known; the UI then falls back to the file name. */
  title: string | null
  subtitle: string | null
  abstract: string | null
  year: number | null
  publishedOn: string | null
  venueId: string | null
  volume: string | null
  issue: string | null
  pages: string | null
  publisher: string | null
  doi: string | null
  arxivId: string | null
  arxivVersion: number | null
  isbn: string | null
  url: string | null
  openAccessUrl: string | null
  language: string | null
  paperType: string | null
  keywords: string | null
  citationCount: number | null
  citationCountAt: string | null
  citationKey: string | null
  authorOrder: AuthorOrder
  metadataState: MetadataState
  status: ReadingStatus
  statusReason: string | null
  depth: ReadingDepth | null
  importance: number | null
  /** Include this paper's PDF in "Marked only" backups. */
  keepCopy: boolean
  foundVia: string | null
  recommendedBy: string | null
  whyNow: string | null
  /** How the paper came about: the state of the field, what it built on, what followed. */
  historicalContext: string | null
}

export type FileKind = 'paper' | 'notes'

export interface LibraryFile extends Entity {
  /** Null while a handwritten-notes PDF is still unsorted. */
  paperId: string | null
  kind: FileKind
  sha256: string
  fingerprint: string | null
  /** Path relative to the library folder, with forward slashes. */
  fileName: string
  originalName: string
  sizeBytes: number
  pageCount: number
  hasText: boolean
  isPrimary: boolean
}

export interface Person extends Entity {
  name: string
  familyName: string | null
  nameVariants: string[]
  orcid: string | null
  dblpId: string | null
  openalexId: string | null
  homepage: string | null
  affiliation: string | null
  notes: string | null
}

export interface PaperAuthor extends Entity {
  paperId: string
  personId: string
  position: number
  /** The name exactly as printed on this paper. */
  printedName: string
  affiliation: string | null
  isCorresponding: boolean
  isEqualContribution: boolean
}

export type VenueType = 'conference' | 'journal' | 'preprint' | 'workshop' | 'book' | 'other'

export interface Venue extends Entity {
  name: string
  abbreviation: string | null
  type: VenueType | null
  aliases: string[]
  publisher: string | null
  issn: string | null
  website: string | null
  rank: string | null
  notes: string | null
}

export interface FieldSource extends Entity {
  paperId: string
  field: string
  source: string
  fetchedAt: string
  locked: boolean
}

export interface MetadataRecord extends Entity {
  paperId: string
  source: string
  externalId: string
  fetchedAt: string
  raw: unknown
}

export interface ReadThrough extends Entity {
  paperId: string
  number: number
  name: string | null
  purpose: string | null
  depth: ReadingDepth | null
  finishedAt: string | null
  takeaway: string | null
  citeFor: string | null
  nextSteps: string | null
}

export interface HighlightKind extends Entity {
  name: string
  icon: string
  color: string
  hint: string
  shortcut: string | null
  position: number
  isRetired: boolean
  /** Highlights of this kind can be answered (open, answered, dropped). */
  isQuestion: boolean
  showBadge: boolean
}

/** x0, y0, x1, y1 in PDF points, origin at the bottom left. */
export type PdfRect = [number, number, number, number]

/** Where a highlight sits on one page. Area highlights have an empty text range. */
export interface PageAnchor {
  page: number
  start: number
  end: number
  rects: PdfRect[]
}

export type HighlightType = 'text' | 'area'
export type AnchorState = 'attached' | 'moved' | 'orphan'
export type QuestionStatus = 'open' | 'answered' | 'dropped'

export interface Highlight extends Entity {
  paperId: string
  fileId: string
  readThroughId: string
  kindId: string
  type: HighlightType
  anchors: PageAnchor[]
  /** First page and offset, so lists sort in reading order without decoding anchors. */
  page: number
  sortOffset: number
  quoteExact: string
  quotePrefix: string
  quoteSuffix: string
  reason: string
  paraphrase: string | null
  /** Transcription of an area highlight, usually LaTeX. */
  transcription: string | null
  color: string | null
  importance: number | null
  anchorState: AnchorState
  questionStatus: QuestionStatus | null
  answer: string | null
  answeredAt: string | null
}

export interface Note extends Entity {
  paperId: string | null
  projectId: string | null
  title: string
  body: string
}

export type ProjectStatus = 'active' | 'archived'

export interface Project extends Entity {
  name: string
  description: string | null
  status: ProjectStatus
  color: string | null
  deadline: string | null
}

export interface ProjectPaper extends Entity {
  projectId: string
  paperId: string
  role: string | null
  note: string | null
  position: number
}

export interface Collection extends Entity {
  name: string
  parentId: string | null
  position: number
}

export interface CollectionPaper extends Entity {
  collectionId: string
  paperId: string
  note: string | null
  position: number
}

export interface Tag extends Entity {
  /** Slashes make a hierarchy: `method/graph-theory`. */
  name: string
  color: string | null
}

export interface PaperTag extends Entity {
  paperId: string
  tagId: string
}

export interface HighlightTag extends Entity {
  highlightId: string
  tagId: string
}

export type CustomFieldType = 'text' | 'number' | 'date' | 'select' | 'multi_select'
export type CustomFieldValue = string | number | string[]

export interface CustomField extends Entity {
  name: string
  type: CustomFieldType
  options: string[]
  position: number
}

export interface CustomValue extends Entity {
  fieldId: string
  paperId: string
  value: CustomFieldValue | null
  /** A highlight that backs up this value. */
  highlightId: string | null
}

export interface LinkType extends Entity {
  name: string
  inverseName: string
  position: number
}

export type LinkEndType = 'paper' | 'highlight'

export interface Link extends Entity {
  typeId: string
  fromType: LinkEndType
  fromId: string
  toType: LinkEndType
  toId: string
  note: string | null
}

export interface SavedSearch extends Entity {
  name: string
  query: SearchQuery
}

export type MatrixSource =
  | { type: 'all' }
  /** `search` is a saved search. */
  | { type: 'project' | 'collection' | 'search'; id: string }

export type MatrixColumn =
  { type: 'paper'; field: PaperColumnId } | { type: 'custom'; fieldId: string }

export interface Matrix extends Entity {
  name: string
  paperSource: MatrixSource
  columns: MatrixColumn[]
}

export interface Clip extends Entity {
  fileId: string
  page: number
  rect: PdfRect
  transcription: string
}

/** A clip can be filed on several highlights, or in a paper's extra notes. */
export interface ClipPlacement extends Entity {
  clipId: string
  paperId: string
  highlightId: string | null
}

export interface ReportTemplate extends Entity {
  name: string
  body: string
}

/** Every user-data table, keyed by its SQL name. */
export interface UserRows {
  venues: Venue
  people: Person
  papers: Paper
  files: LibraryFile
  paper_authors: PaperAuthor
  field_sources: FieldSource
  metadata_records: MetadataRecord
  read_throughs: ReadThrough
  highlight_kinds: HighlightKind
  highlights: Highlight
  projects: Project
  notes: Note
  project_papers: ProjectPaper
  collections: Collection
  collection_papers: CollectionPaper
  tags: Tag
  paper_tags: PaperTag
  highlight_tags: HighlightTag
  custom_fields: CustomField
  custom_values: CustomValue
  link_types: LinkType
  links: Link
  saved_searches: SavedSearch
  matrices: Matrix
  clips: Clip
  clip_placements: ClipPlacement
  report_templates: ReportTemplate
}

export type UserTable = keyof UserRows
