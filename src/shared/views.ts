import type {
  FieldSource,
  LibraryFile,
  Paper,
  PaperAuthor,
  Person,
  ReadThrough,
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
