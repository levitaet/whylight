import {
  BIB_FIELDS,
  type AuthorRecord,
  type BibField,
  type BibValues,
  type LockableField,
  type SourceId,
  type SourceRecord,
  type VenueRecord
} from '../../shared/metadata'
import { nameKey } from './names'

export interface Sourced<T> {
  value: T
  source: SourceId
}

export interface MergedMetadata {
  values: { [F in BibField]?: Sourced<NonNullable<BibValues[F]>> }
  authors: Sourced<AuthorRecord[]> | null
  venue: Sourced<VenueRecord> | null
}

/** Publishers register with Crossref and DBLP is curated by hand, so they win by default. */
const DEFAULT_ORDER: readonly SourceId[] = [
  'crossref',
  'dblp',
  'openalex',
  'semantic_scholar',
  'arxiv',
  'zotero',
  'grobid'
]

/** Fields some other source knows better. Sources left out come last. */
const PREFERRED: { [F in LockableField]?: readonly SourceId[] } = {
  // The authors' own text. Crossref often has none, and OpenAlex rebuilds it from an index.
  abstract: ['arxiv', 'crossref', 'semantic_scholar'],
  arxivId: ['arxiv'],
  openAccessUrl: ['arxiv', 'openalex'],
  // Counts are only comparable within one source, and OpenAlex covers the most papers.
  citationCount: ['openalex', 'semantic_scholar'],
  keywords: ['openalex']
}

/** Picks the best source per field. */
export function mergeRecords(records: readonly SourceRecord[]): MergedMetadata {
  const inOrder = (field: LockableField): SourceRecord[] => {
    const order = [...new Set([...(PREFERRED[field] ?? []), ...DEFAULT_ORDER])]
    // Plug-ins come last: they fill gaps, and don't overrule the sources Whylight chose.
    const rank = (source: SourceId): number =>
      order.includes(source) ? order.indexOf(source) : order.length
    return records.toSorted((a, b) => rank(a.source) - rank(b.source))
  }

  const values: Partial<Record<BibField, Sourced<unknown>>> = {}
  for (const field of BIB_FIELDS) {
    const candidates = inOrder(field).filter(({ values }) => values[field] != null)
    const best =
      field === 'title'
        ? (candidates.find(({ values }) => !isShouted(values.title!)) ?? candidates[0])
        : candidates[0]
    if (best) values[field] = { value: best.values[field], source: best.source }
  }
  return {
    values: values as MergedMetadata['values'],
    authors: mergeAuthors(inOrder('authors')),
    venue: mergeVenue(inOrder('venue'))
  }
}

/** Some publishers register titles in capitals. */
const isShouted = (title: string): boolean => title.length > 12 && title === title.toUpperCase()

/** One source decides who the authors are and in what order. The others only add ids to them. */
function mergeAuthors(records: readonly SourceRecord[]): MergedMetadata['authors'] {
  const best = records.find(({ authors }) => authors.length > 0)
  if (!best) return null
  const value = best.authors.map((author) => {
    const same = records.flatMap(({ authors }) =>
      authors.filter(({ name }) => nameKey(name) === nameKey(author.name))
    )
    const first = <K extends keyof AuthorRecord>(field: K): AuthorRecord[K] =>
      author[field] ?? same.find((other) => other[field] !== null)?.[field] ?? author[field]
    return {
      ...author,
      affiliation: first('affiliation'),
      orcid: first('orcid'),
      openalexId: first('openalexId'),
      dblpId: first('dblpId')
    }
  })
  return { value, source: best.source }
}

function mergeVenue(records: readonly SourceRecord[]): MergedMetadata['venue'] {
  const known = records.filter((record) => record.venue !== null)
  // "arXiv" is only the venue of a paper that wasn't published anywhere else.
  const best = known.find(({ venue }) => venue!.type !== 'preprint') ?? known[0]
  if (!best) return null
  const sameType = known.filter(({ venue }) => venue!.type === best.venue!.type)
  return {
    source: best.source,
    value: {
      ...best.venue!,
      abbreviation:
        best.venue!.abbreviation ??
        sameType.find(({ venue }) => venue!.abbreviation)?.venue!.abbreviation ??
        null
    }
  }
}
