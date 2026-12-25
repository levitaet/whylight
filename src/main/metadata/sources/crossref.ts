import type { VenueType } from '../../../shared/entities'
import type { PaperIds } from '../../../shared/identifiers'
import type { SourceRecord } from '../../../shared/metadata'
import { parseJson, type HttpClient } from '../http-client'
import type { FetchedRecord, MetadataSource } from '../metadata-source'
import { author, isoDate, known, plainText, venue } from '../normalize'

interface CrossrefWork {
  DOI: string
  type?: string
  title?: string[]
  subtitle?: string[]
  abstract?: string
  author?: {
    given?: string
    family?: string
    name?: string
    ORCID?: string
    affiliation?: { name?: string }[]
  }[]
  'container-title'?: string[]
  'short-container-title'?: string[]
  issued?: { 'date-parts'?: number[][] }
  volume?: string
  issue?: string
  page?: string
  publisher?: string
  ISSN?: string[]
  ISBN?: string[]
  URL?: string
  language?: string
  'is-referenced-by-count'?: number
}

const API = 'https://api.crossref.org/works'

const VENUE_TYPES: Record<string, VenueType> = {
  'journal-article': 'journal',
  'proceedings-article': 'conference',
  'posted-content': 'preprint',
  'book-chapter': 'book'
}

export class Crossref implements MetadataSource {
  readonly id = 'crossref'

  /** With an email, Crossref answers from its faster "polite" servers. */
  constructor(
    private readonly http: HttpClient,
    private readonly contactEmail: () => string | null
  ) {}

  async lookup({ doi }: PaperIds): Promise<FetchedRecord | null> {
    if (!doi) return null
    const text = await this.http.get(this.url(`/${encodeURIComponent(doi)}`))
    if (text === null) return null
    return this.fetched(parseJson<{ message: CrossrefWork }>(text, 'Crossref').message)
  }

  async search(title: string): Promise<FetchedRecord[]> {
    const text = await this.http.get(this.url('', { 'query.bibliographic': title, rows: '5' }))
    if (text === null) return []
    const { message } = parseJson<{ message: { items: CrossrefWork[] } }>(text, 'Crossref')
    return message.items.map((work) => this.fetched(work))
  }

  parse(raw: unknown): SourceRecord {
    const work = raw as CrossrefWork
    const dateParts = work.issued?.['date-parts']?.[0]
    return {
      source: this.id,
      externalId: work.DOI,
      values: known({
        title: plainText(work.title?.[0]),
        subtitle: plainText(work.subtitle?.[0]),
        abstract: plainText(work.abstract),
        year: dateParts?.[0],
        publishedOn: isoDate(dateParts),
        volume: work.volume,
        issue: work.issue,
        pages: work.page,
        publisher: work.publisher,
        doi: work.DOI.toLowerCase(),
        isbn: work.ISBN?.[0],
        url: work.URL,
        language: work.language,
        paperType: work.type,
        citationCount: work['is-referenced-by-count']
      }),
      authors: (work.author ?? []).map(({ given, family, name, ORCID, affiliation }) =>
        author(name ?? [given, family].filter(Boolean).join(' '), {
          familyName: family ?? name ?? null,
          affiliation: affiliation?.[0]?.name ?? null,
          orcid: ORCID?.split('/').at(-1) ?? null
        })
      ),
      venue: venue(work['container-title']?.[0], {
        type: VENUE_TYPES[work.type ?? ''],
        abbreviation: work['short-container-title']?.[0],
        issn: work.ISSN?.[0]
      })
    }
  }

  private fetched(work: CrossrefWork): FetchedRecord {
    // Reference lists can be hundreds of entries long, and nothing reads them.
    return { record: this.parse(work), raw: { ...work, reference: undefined } }
  }

  private url(path: string, query: Record<string, string> = {}): string {
    const email = this.contactEmail()
    const parameters = new URLSearchParams({ ...query, ...(email && { mailto: email }) })
    return `${API}${path}${parameters.size > 0 ? `?${parameters}` : ''}`
  }
}
