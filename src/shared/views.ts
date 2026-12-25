import type {
  Collection,
  CustomValue,
  FieldSource,
  Highlight,
  LibraryFile,
  LinkEndType,
  Note,
  Paper,
  PaperAuthor,
  Person,
  Project,
  ReadThrough,
  Tag,
  UserTable,
  Venue
} from './entities'

/** Shapes the renderer reads. Composed from entities by `src/main/db/queries`. */

export interface PaperSummary extends Pick<
  Paper,
  'id' | 'year' | 'createdAt' | 'status' | 'keepCopy' | 'metadataState' | 'importance' | 'depth'
> {
  /** The paper's title, or its file name while the title is unknown. */
  title: string
  hasTitle: boolean
  authors: string[]
  venue: string | null
  highlightCount: number
  /** Highlights per kind id. */
  kindCounts: Record<string, number>
  openQuestions: number
  orphanCount: number
  fileId: string | null
  needsPdf: boolean
  lastReadAt: string | null
}

export interface PaperFile extends LibraryFile {
  isMissing: boolean
}

export interface PaperDetail {
  paper: Paper
  title: string
  files: PaperFile[]
  authors: PaperAuthor[]
  venue: Venue | null
  readThroughs: ReadThrough[]
  fieldSources: FieldSource[]
}

export interface PersonSummary {
  id: string
  name: string
  affiliation: string | null
  paperCount: number
}

export interface PersonDetail {
  person: Person
  papers: {
    id: string
    title: string
    year: number | null
    venue: string | null
    /** Place in the author list, from 1. */
    position: number
    authorCount: number
  }[]
}

export interface VenueSummary {
  id: string
  name: string
  abbreviation: string | null
  paperCount: number
}

export interface VenueDetail {
  venue: Venue
  papers: { id: string; title: string; year: number | null }[]
}

export interface ReadingPosition {
  page: number
  /** Distance from the bottom of the page to the top of the window, in PDF points. */
  top: number
  /** A pdf.js scale: "page-width", "page-fit" or a number. */
  scale: string
}

export interface TrashItem {
  table: UserTable
  id: string
  label: string
  /** Such as the paper a highlight belongs to. */
  context: string | null
  deletedAt: string
}

export interface HistoryEntry {
  seq: number
  label: string
  createdAt: string
  /** Fields as they were after this change. Only the ones it touched. */
  changes: { field: string; before: unknown; after: unknown }[]
}

export interface ProjectSummary extends Project {
  paperCount: number
  openQuestions: number
}

export interface CollectionSummary extends Collection {
  /** Papers placed directly in it, not in the collections inside. */
  paperIds: string[]
}

export interface TagSummary extends Tag {
  paperCount: number
  highlightCount: number
}

/** For a set of papers: how many of them are in each group, by id. */
export interface Memberships {
  projects: Record<string, number>
  collections: Record<string, number>
  tags: Record<string, number>
}

export interface PaperExtras {
  values: CustomValue[]
  notes: Note[]
}

export interface HighlightInPaper extends Highlight {
  paperTitle: string
}

/** A paper or highlight, with what is needed to show it and go there. */
export interface ItemReference {
  type: LinkEndType
  id: string
  paperId: string
  label: string
}

export interface HighlightExtras {
  tags: string[]
  answeredBy: ItemReference | null
}

/** One stretch of reading, without the pauses. */
export interface Sitting {
  id: string
  paperId: string
  readThroughId: string | null
  startedAt: string
  endedAt: string
  activeSeconds: number
  firstPage: number
  lastPage: number
}
