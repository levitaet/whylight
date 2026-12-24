import type { VenueType } from '../../../shared/entities'
import { cleanDoi, type PaperIds } from '../../../shared/identifiers'
import type { SourceRecord } from '../../../shared/metadata'
import { parseJson, type HttpClient } from '../http-client'
import type { FetchedRecord, MetadataSource } from '../metadata-source'
import { author, known, plainText, venue } from '../normalize'

interface DblpAuthor {
  '@pid': string
  text: string
}

interface DblpInfo {
  key: string
  title: string
  authors?: { author: DblpAuthor | DblpAuthor[] }
  venue?: string | string[]
  volume?: string
  number?: string
  pages?: string
  year?: string
  type?: string
  doi?: string
  ee?: string
}

interface DblpAnswer {
  result: { hits: { hit?: { info: DblpInfo }[] } }
}

const API = 'https://dblp.org/search/publ/api'

const VENUE_TYPES: Record<string, VenueType> = {
  'Conference and Workshop Papers': 'conference',
  'Journal Articles': 'journal',
  'Informal and Other Publications': 'preprint'
}

export class Dblp implements MetadataSource {
  readonly id = 'dblp'

  constructor(private readonly http: HttpClient) {}

  async lookup({ doi }: PaperIds): Promise<FetchedRecord | null> {
    if (!doi) return null
    const found = await this.query(doi)
    return found.find(({ record }) => record.values.doi === doi) ?? null
  }

  search(title: string): Promise<FetchedRecord[]> {
    return this.query(title)
  }

  parse(raw: unknown): SourceRecord {
    const info = raw as DblpInfo
    const authors = info.authors ? [info.authors.author].flat() : []
    return {
      source: this.id,
      externalId: info.key,
      values: known({
        // DBLP ends every title with a full stop.
        title: plainText(info.title)?.replace(/\.$/, ''),
        year: info.year ? Number(info.year) : null,
        volume: info.volume,
        issue: info.number,
        pages: info.pages,
        doi: info.doi && cleanDoi(info.doi),
        url: info.ee
      }),
      authors: authors.map(({ text, '@pid': dblpId }) =>
        // Namesakes are numbered: "Jian Sun 0001".
        author(text.replace(/ \d{4}$/, ''), { dblpId })
      ),
      venue: this.venueOf(info)
    }
  }

  private venueOf({ venue: names, type }: DblpInfo): SourceRecord['venue'] {
    const [name] = [names ?? []].flat()
    // DBLP uses short names, such as "CVPR".
    return venue(name, { type: VENUE_TYPES[type ?? ''], abbreviation: name })
  }

  private async query(words: string): Promise<FetchedRecord[]> {
    const parameters = new URLSearchParams({ q: words, format: 'json', h: '5' })
    const text = await this.http.get(`${API}?${parameters}`)
    if (text === null) return []
    const { hit = [] } = parseJson<DblpAnswer>(text, 'DBLP').result.hits
    return hit.map(({ info }) => ({ record: this.parse(info), raw: info }))
  }
}
