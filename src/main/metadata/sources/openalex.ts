import type { VenueType } from '../../../shared/entities'
import type { PaperIds } from '../../../shared/identifiers'
import type { SourceRecord } from '../../../shared/metadata'
import { parseJson, type HttpClient } from '../http-client'
import type { FetchedRecord, MetadataSource } from '../metadata-source'
import { author, known, plainText, publisherIds, venue } from '../normalize'

interface OpenAlexWork {
  id: string
  doi?: string | null
  title?: string | null
  publication_year?: number | null
  publication_date?: string | null
  language?: string | null
  type?: string | null
  primary_location?: {
    landing_page_url?: string | null
    source?: { display_name?: string; issn_l?: string | null; type?: string | null } | null
  } | null
  open_access?: { oa_url?: string | null }
  authorships?: {
    author: { id: string | null; display_name: string; orcid?: string | null }
    raw_author_name?: string
    institutions?: { display_name: string }[]
  }[]
  cited_by_count?: number
  biblio?: {
    volume?: string | null
    issue?: string | null
    first_page?: string | null
    last_page?: string | null
  }
  keywords?: { display_name: string }[]
  abstract_inverted_index?: Record<string, number[]> | null
}

const API = 'https://api.openalex.org/works'
/** Only what `parse` reads. Whole works list thousands of citations and concepts. */
const FIELDS = [
  'id',
  'doi',
  'title',
  'publication_year',
  'publication_date',
  'language',
  'type',
  'primary_location',
  'open_access',
  'authorships',
  'cited_by_count',
  'biblio',
  'keywords',
  'abstract_inverted_index'
].join(',')

const VENUE_TYPES: Record<string, VenueType> = {
  journal: 'journal',
  conference: 'conference',
  repository: 'preprint'
}

export class OpenAlex implements MetadataSource {
  readonly id = 'openalex'

  constructor(
    private readonly http: HttpClient,
    private readonly credentials: () => { contactEmail: string | null; openAlexKey: string | null }
  ) {}

  async lookup({ doi, arxivId }: PaperIds): Promise<FetchedRecord | null> {
    const id = doi ?? (arxivId && `10.48550/arxiv.${arxivId}`)
    if (!id) return null
    const text = await this.http.get(this.url(`/https://doi.org/${encodeURI(id)}`))
    return text === null ? null : this.fetched(parseJson<OpenAlexWork>(text, 'OpenAlex'))
  }

  async search(title: string): Promise<FetchedRecord[]> {
    // Commas and colons separate filters in OpenAlex queries.
    const search = title.replace(/[,:|]/g, ' ')
    const text = await this.http.get(this.url('', { search, 'per-page': '5' }))
    if (text === null) return []
    const { results } = parseJson<{ results: OpenAlexWork[] }>(text, 'OpenAlex')
    return results.map((work) => this.fetched(work))
  }

  parse(raw: unknown): SourceRecord {
    const work = raw as OpenAlexWork
    const { first_page: first, last_page: last, volume, issue } = work.biblio ?? {}
    const place = work.primary_location?.source
    return {
      source: this.id,
      externalId: idOf(work.id),
      values: known({
        title: plainText(work.title),
        abstract: abstractFrom(work.abstract_inverted_index),
        year: work.publication_year,
        publishedOn: work.publication_date,
        volume,
        issue,
        pages: first && last && first !== last ? `${first}-${last}` : first,
        ...publisherIds(work.doi),
        url: work.primary_location?.landing_page_url,
        openAccessUrl: work.open_access?.oa_url,
        language: work.language,
        paperType: work.type,
        keywords: work.keywords?.map((keyword) => keyword.display_name).join(', '),
        citationCount: work.cited_by_count
      }),
      authors: (work.authorships ?? []).map(({ author: person, raw_author_name, institutions }) =>
        author(raw_author_name ?? person.display_name, {
          openalexId: person.id && idOf(person.id),
          orcid: person.orcid?.split('/').at(-1) ?? null,
          affiliation: institutions?.[0]?.display_name ?? null
        })
      ),
      venue: venue(place?.display_name, {
        type: VENUE_TYPES[place?.type ?? ''],
        issn: place?.issn_l
      })
    }
  }

  private fetched(work: OpenAlexWork): FetchedRecord {
    return { record: this.parse(work), raw: work }
  }

  private url(path: string, query: Record<string, string> = {}): string {
    const { contactEmail, openAlexKey } = this.credentials()
    const parameters = new URLSearchParams({
      ...query,
      select: FIELDS,
      ...(contactEmail && { mailto: contactEmail }),
      ...(openAlexKey && { api_key: openAlexKey })
    })
    return `${API}${path}?${parameters}`
  }
}

const idOf = (url: string): string => url.split('/').at(-1) ?? url

/** OpenAlex stores abstracts as word → positions. */
function abstractFrom(index: Record<string, number[]> | null | undefined): string | null {
  if (!index) return null
  const words: string[] = []
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words[position] = word
  }
  return plainText(words.join(' '))
}
