import { parseArxivId, type PaperIds } from '../../../shared/identifiers'
import type { SourceRecord } from '../../../shared/metadata'
import type { HttpClient } from '../http-client'
import type { FetchedRecord, MetadataSource } from '../metadata-source'
import { author, known, plainText, venue } from '../normalize'

const API = 'https://export.arxiv.org/api/query'

/** arXiv answers with an Atom feed. The raw record is one `<entry>` as text. */
export class Arxiv implements MetadataSource {
  readonly id = 'arxiv'
  readonly isSlow = true

  constructor(private readonly http: HttpClient) {}

  async lookup({ arxivId, arxivVersion }: PaperIds): Promise<FetchedRecord | null> {
    if (!arxivId) return null
    const version = arxivVersion ? `v${arxivVersion}` : ''
    return (await this.query({ id_list: `${arxivId}${version}` }))[0] ?? null
  }

  search(title: string): Promise<FetchedRecord[]> {
    const words = title.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim()
    return this.query({ search_query: `ti:"${words}"`, max_results: '5' })
  }

  parse(raw: unknown): SourceRecord {
    const entry = String(raw)
    const id = tag(entry, 'id') ?? ''
    const ids = parseArxivId(id)
    const published = tag(entry, 'published')?.slice(0, 10) ?? null
    const journal = tag(entry, 'arxiv:journal_ref')
    return {
      source: this.id,
      externalId: ids?.arxivId ?? id,
      values: known({
        title: plainText(tag(entry, 'title')),
        abstract: plainText(tag(entry, 'summary'))?.replace(/---/g, '—'),
        year: published ? Number(published.slice(0, 4)) : null,
        publishedOn: published,
        doi: tag(entry, 'arxiv:doi')?.toLowerCase(),
        arxivId: ids?.arxivId,
        arxivVersion: ids?.arxivVersion,
        url: ids && `https://arxiv.org/abs/${ids.arxivId}`,
        openAccessUrl: ids && `https://arxiv.org/pdf/${ids.arxivId}`,
        paperType: 'preprint',
        keywords: [...entry.matchAll(/<category term="([^"]+)"/g)]
          .map(([, term]) => term)
          .join(', ')
      }),
      authors: [...entry.matchAll(/<author>([\s\S]*?)<\/author>/g)].map(([, block]) =>
        author(tag(block, 'name') ?? '', {
          affiliation: plainText(tag(block, 'arxiv:affiliation'))
        })
      ),
      venue: journal ? null : venue('arXiv', { type: 'preprint', abbreviation: 'arXiv' })
    }
  }

  private async query(parameters: Record<string, string>): Promise<FetchedRecord[]> {
    const feed = (await this.http.get(`${API}?${new URLSearchParams(parameters)}`)) ?? ''
    return (
      [...feed.matchAll(/<entry>[\s\S]*?<\/entry>/g)]
        .map(([entry]) => ({ record: this.parse(entry), raw: entry }))
        // An unknown id comes back as an entry that describes the error.
        .filter(({ record }) => record.values.arxivId && record.authors.length > 0)
    )
  }
}

function tag(xml: string, name: string): string | null {
  return new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml)?.[1].trim() ?? null
}
