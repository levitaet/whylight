import { basename } from 'node:path'
import { readFile } from 'node:fs/promises'
import type { AuthorRecord, SourceRecord } from '../../shared/metadata'
import type { HttpClient } from './http-client'
import type { FetchedRecord, HeaderReader } from './metadata-source'
import { author, known, plainText, publisherIds, venue } from './normalize'

/** Its models load with the first request, which takes a while. */
const TIMEOUT_MS = 90_000

/**
 * GROBID runs on the user's own computer or server and reads the first pages of a PDF. It is off until
 * an address is set. The raw record is the TEI header as text.
 */
export class Grobid implements HeaderReader {
  readonly id = 'grobid'

  constructor(
    private readonly http: HttpClient,
    /** Null when GROBID is off. */
    private readonly address: () => string | null
  ) {}

  async read(pdfPath: string): Promise<FetchedRecord | null> {
    const address = this.address()
    if (!address) return null
    const form = new FormData()
    form.append('input', new Blob([await readFile(pdfPath)]), basename(pdfPath))
    // Whylight asks the metadata sources itself.
    form.append('consolidateHeader', '0')
    const tei = await this.http.post(endpoint(address, 'processHeaderDocument'), form, {
      headers: { Accept: 'application/xml' },
      timeoutMs: TIMEOUT_MS
    })
    const record = tei && this.parse(tei)
    return record && record.values.title ? { record, raw: tei } : null
  }

  /** Whether GROBID answers at an address. */
  async isAlive(address: string): Promise<boolean> {
    try {
      return (await this.http.get(endpoint(address, 'isalive')))?.trim() === 'true'
    } catch {
      return false
    }
  }

  parse(raw: unknown): SourceRecord {
    const tei = String(raw)
    const source = element(tei, 'sourceDesc') ?? ''
    const published = /<date[^>]* when="(\d{4}(?:-\d\d(?:-\d\d)?)?)/.exec(source)?.[1] ?? null
    const doi = /<idno type="DOI">([^<]+)</.exec(source)?.[1]
    const arxiv = /<idno type="arXiv">([^<]+)</.exec(source)?.[1]
    return {
      source: this.id,
      externalId: /<idno type="MD5">([^<]+)</.exec(source)?.[1] ?? '',
      values: known({
        title: plainText(element(element(tei, 'titleStmt') ?? '', 'title')),
        abstract: plainText(element(tei, 'abstract')),
        year: published ? Number(published.slice(0, 4)) : null,
        publishedOn: published,
        publisher: plainText(element(source, 'publisher')),
        ...publisherIds(arxiv ?? doi),
        ...(arxiv && doi ? publisherIds(doi) : {}),
        keywords: elements(element(tei, 'keywords') ?? '', 'term')
          .map(plainText)
          .filter(Boolean)
          .join(', ')
      }),
      authors: elements(element(source, 'analytic') ?? '', 'author').flatMap(readAuthor),
      venue: venue(/<title level="[jm]"[^>]*>([^<]+)</.exec(element(source, 'monogr') ?? '')?.[1])
    }
  }
}

function readAuthor(block: string): AuthorRecord[] {
  const person = element(block, 'persName')
  if (!person) return []
  const names = [...elements(person, 'forename'), ...elements(person, 'surname')]
  const familyName = plainText(element(person, 'surname'))
  const institution = /<orgName type="institution"[^>]*>([^<]+)</.exec(block)?.[1]
  const orcid = /<idno type="ORCID">([^<]+)</.exec(block)?.[1] ?? null
  return [
    author(names.join(' '), {
      ...(familyName && { familyName }),
      affiliation: plainText(institution),
      orcid
    })
  ]
}

const endpoint = (address: string, method: string): string =>
  `${address.replace(/\/+$/, '')}/api/${method}`

const elements = (xml: string, name: string): string[] =>
  [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map(
    ([, content]) => content
  )

const element = (xml: string, name: string): string | null => elements(xml, name)[0] ?? null
