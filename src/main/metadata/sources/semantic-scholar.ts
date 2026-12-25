import type { VenueType } from '../../../shared/entities'
import type { PaperIds } from '../../../shared/identifiers'
import type { SourceRecord } from '../../../shared/metadata'
import { parseJson, type HttpClient } from '../http-client'
import type { FetchedRecord, MetadataSource } from '../metadata-source'
import { author, known, plainText, publisherIds, venue } from '../normalize'

interface S2Paper {
  paperId: string
  externalIds?: { DOI?: string; ArXiv?: string } | null
  title?: string | null
  abstract?: string | null
  year?: number | null
  publicationDate?: string | null
  venue?: string | null
  publicationVenue?: {
    name?: string
    type?: string
    issn?: string
    alternate_names?: string[]
  } | null
  journal?: { name?: string; volume?: string; pages?: string } | null
  openAccessPdf?: { url?: string } | null
  citationCount?: number | null
  authors?: { name: string }[]
}

const API = 'https://api.semanticscholar.org/graph/v1/paper'
const FIELDS = [
  'title',
  'abstract',
  'year',
  'venue',
  'publicationVenue',
  'publicationDate',
  'externalIds',
  'authors',
  'journal',
  'openAccessPdf',
  'citationCount'
].join(',')

const isVenueType = (type: string | undefined): type is VenueType =>
  type === 'conference' || type === 'journal'

export class SemanticScholar implements MetadataSource {
  readonly id = 'semantic_scholar'

  constructor(private readonly http: HttpClient) {}

  async lookup({ doi, arxivId }: PaperIds): Promise<FetchedRecord | null> {
    const id = doi ? `DOI:${doi}` : arxivId && `ARXIV:${arxivId}`
    if (!id) return null
    const text = await this.http.get(`${API}/${encodeURI(id)}?fields=${FIELDS}`)
    return text === null ? null : this.fetched(parseJson<S2Paper>(text, 'Semantic Scholar'))
  }

  async search(title: string): Promise<FetchedRecord[]> {
    const parameters = new URLSearchParams({ query: title, fields: FIELDS, limit: '5' })
    const text = await this.http.get(`${API}/search?${parameters}`)
    if (text === null) return []
    const { data = [] } = parseJson<{ data?: S2Paper[] }>(text, 'Semantic Scholar')
    return data.map((paper) => this.fetched(paper))
  }

  parse(raw: unknown): SourceRecord {
    const paper = raw as S2Paper
    const place = paper.publicationVenue
    return {
      source: this.id,
      externalId: paper.paperId,
      values: known({
        title: plainText(paper.title),
        abstract: plainText(paper.abstract),
        year: paper.year,
        publishedOn: paper.publicationDate,
        volume: paper.journal?.volume,
        pages: paper.journal?.pages?.replace(/\s+/g, ''),
        arxivId: paper.externalIds?.ArXiv?.toLowerCase(),
        ...publisherIds(paper.externalIds?.DOI),
        openAccessUrl: paper.openAccessPdf?.url,
        citationCount: paper.citationCount
      }),
      authors: (paper.authors ?? []).map(({ name }) => author(name)),
      venue: venue(place?.name ?? paper.venue, {
        type: isVenueType(place?.type) ? place.type : undefined,
        abbreviation: place?.alternate_names?.find((name) => /^[A-Z][A-Za-z]*[A-Z]$/.test(name)),
        issn: place?.issn
      })
    }
  }

  private fetched(paper: S2Paper): FetchedRecord {
    return { record: this.parse(paper), raw: paper }
  }
}
