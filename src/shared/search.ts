/** What the search page asks and gets back. */

export type FacetId =
  | 'kind'
  | 'question'
  | 'tag'
  | 'project'
  | 'collection'
  | 'author'
  | 'venue'
  | 'year'
  | 'status'
  | 'reading'

/** Chosen values per facet. */
export type SearchFilters = Partial<Record<FacetId, string[]>>

/** Also what a saved search stores. */
export interface SearchQuery {
  text: string
  filters: SearchFilters
}

export interface TextPart {
  text: string
  isMatch: boolean
}

export interface HighlightHit {
  type: 'highlight'
  id: string
  kindId: string
  page: number
  quote: TextPart[]
  /** The reason and whatever else you wrote on it. */
  comment: TextPart[]
}

/** Offsets in the text of a page, as in `buildPageText`. */
export interface Passage {
  page: number
  start: number
  end: number
}

export interface PageHit {
  type: 'page'
  fileId: string
  /** From a PDF of handwritten notes instead of the paper. */
  isHandwritten: boolean
  passage: Passage
  excerpt: TextPart[]
}

/** Anything else that belongs to a paper: its abstract, a note or a handwritten clip. */
export interface TextHit {
  type: 'abstract' | 'note' | 'clip'
  id: string
  excerpt: TextPart[]
}

export type SearchHit = HighlightHit | PageHit | TextHit

export interface SearchGroup {
  paperId: string
  title: TextPart[]
  authors: TextPart[][]
  venue: string | null
  year: number | null
  hits: SearchHit[]
  /** Hits left out to keep the list short. `search.hitsOf` gives all of them. */
  moreHits: number
}

export interface FacetValue {
  value: string
  label: string
  /** How many papers you would see with this value chosen. */
  count: number
  isSelected: boolean
}

export interface Facet {
  id: FacetId
  label: string
  values: FacetValue[]
}

/** A word nothing contains, and the similar words searched instead. */
export interface Correction {
  typed: string
  used: string[]
}

export interface SearchResults {
  groups: SearchGroup[]
  paperCount: number
  highlightCount: number
  facets: Facet[]
  corrections: Correction[]
  /**
   * PDFs of handwritten notes to look through by eye. Filled only when little was found, because
   * handwriting is often recognized wrongly.
   */
  notesToCheck: NotesFile[]
}

export interface NotesFile {
  fileId: string
  name: string
  paperTitle: string
}

export const hasFilters = ({ filters }: SearchQuery): boolean =>
  Object.values(filters).some((values) => values.length > 0)

export const isEmptyQuery = (query: SearchQuery): boolean =>
  query.text.trim() === '' && !hasFilters(query)
