import type { Paper, Venue } from './entities'

type BuiltInSource =
  'crossref' | 'dblp' | 'arxiv' | 'openalex' | 'semantic_scholar' | 'grobid' | 'zotero'

/** Plug-ins are followed by their name, so it can be shown even after the plug-in is gone. */
export type SourceId = BuiltInSource | `plugin:${string}`

/** Provenance also records values the user typed. */
export type FieldOrigin = SourceId | 'manual' | 'pdf'

/** Bibliographic columns of a paper that sources can fill and the user can edit. */
export const BIB_FIELDS = [
  'title',
  'subtitle',
  'abstract',
  'year',
  'publishedOn',
  'volume',
  'issue',
  'pages',
  'publisher',
  'doi',
  'arxivId',
  'arxivVersion',
  'isbn',
  'url',
  'openAccessUrl',
  'language',
  'paperType',
  'keywords',
  'citationCount'
] as const satisfies readonly (keyof Paper)[]

export type BibField = (typeof BIB_FIELDS)[number]
export type BibValues = Partial<Pick<Paper, BibField>>

/** Fields with provenance and locks: the columns above, plus two that are rows of their own. */
export type LockableField = BibField | 'authors' | 'venue'
export const LOCKABLE_FIELDS: readonly LockableField[] = [...BIB_FIELDS, 'authors', 'venue']

export interface AuthorRecord {
  name: string
  familyName: string | null
  affiliation: string | null
  orcid: string | null
  openalexId: string | null
  dblpId: string | null
}

export type VenueRecord = Pick<Venue, 'name' | 'abbreviation' | 'type' | 'issn'>

/** What one source says about one paper. */
export interface SourceRecord {
  source: SourceId
  /** The paper's id at the source, so it can be found again. */
  externalId: string
  values: BibValues
  authors: AuthorRecord[]
  venue: VenueRecord | null
}

export interface MetadataCandidate {
  record: SourceRecord
  /** 0 to 1: how closely the title matches. */
  score: number
}

export interface CandidateList {
  /** The title that was searched for. */
  query: string
  candidates: MetadataCandidate[]
  /** Sources that didn't answer. */
  unavailable: SourceId[]
}

/** Another value a source offers for a field. */
export interface FieldAlternative {
  field: LockableField
  source: SourceId
  value: string
}

const SOURCE_NAMES: Record<Exclude<FieldOrigin, `plugin:${string}`>, string> = {
  crossref: 'Crossref',
  dblp: 'DBLP',
  arxiv: 'arXiv',
  openalex: 'OpenAlex',
  semantic_scholar: 'Semantic Scholar',
  grobid: 'GROBID',
  zotero: 'Zotero',
  manual: 'You',
  pdf: 'The PDF'
}

export const sourceName = (source: string): string =>
  (SOURCE_NAMES as Record<string, string>)[source] ?? source.replace(/^plugin:/, '')
