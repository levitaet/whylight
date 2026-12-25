import { parseIdentifier, type PaperIds } from '../../shared/identifiers'
import type { SourceRecord } from '../../shared/metadata'
import { author, known, plainText, publisherIds, venue } from '../metadata/normalize'
import type { ZoteroItem } from './zotero-library'

const PAPER_TYPES: Partial<Record<string, string>> = {
  journalArticle: 'journal-article',
  conferencePaper: 'proceedings-article',
  preprint: 'preprint',
  bookSection: 'book-chapter',
  book: 'book',
  thesis: 'dissertation',
  report: 'report'
}
const LITERATURE = new Set([...Object.keys(PAPER_TYPES), 'manuscript', 'document', 'attachment'])

/** Websites, films and such only count when they come with a PDF. */
export const isPaper = ({ type, pdfs }: ZoteroItem): boolean =>
  LITERATURE.has(type) || pdfs.length > 0

/** Zotero's metadata in the form that metadata sources use. */
export function toRecord({ key, type, fields, creators }: ZoteroItem): SourceRecord {
  const container = fields.proceedingsTitle ?? fields.publicationTitle ?? fields.bookTitle
  const published = isoDate(fields.date)
  const authors = creators.filter(({ role }) => role === 'author')
  return {
    source: 'zotero',
    externalId: key,
    values: known({
      title: plainText(fields.title),
      abstract: plainText(fields.abstractNote),
      year: published ? Number(published.slice(0, 4)) : null,
      publishedOn: published,
      volume: fields.volume,
      issue: fields.issue,
      pages: fields.pages,
      publisher: fields.publisher ?? fields.university ?? fields.institution,
      isbn: fields.ISBN,
      url: fields.url,
      language: fields.language,
      paperType: PAPER_TYPES[type],
      ...idsOf(fields)
    }),
    authors: (authors.length > 0 ? authors : creators).map(({ firstName, lastName }) =>
      author(`${firstName ?? ''} ${lastName}`.trim(), { familyName: lastName })
    ),
    venue:
      type === 'preprint'
        ? venue(fields.repository, { type: 'preprint' })
        : venue(container ?? fields.conferenceName, {
            abbreviation: fields.journalAbbreviation ?? null,
            issn: fields.ISSN ?? null
          })
  }
}

function idsOf(fields: ZoteroItem['fields']): Partial<PaperIds> {
  const arxiv = [
    fields.archiveID,
    /^arxiv:\s*\S+/im.exec(fields.extra ?? '')?.[0],
    fields.url?.includes('arxiv.org') ? fields.url : undefined
  ]
    .map((text) => (text ? parseIdentifier(text) : null))
    .find((ids) => ids?.arxivId)
  return { ...(arxiv && { arxivId: arxiv.arxivId }), ...publisherIds(fields.DOI) }
}

/** Zotero writes "2016-06-00 June 2016": a date it can sort by, then what the user typed. */
function isoDate(date: string | undefined): string | null {
  const [, year, month, day] = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/.exec(date ?? '') ?? []
  if (!year || year === '0000') return null
  if (!month || month === '00') return year
  return !day || day === '00' ? `${year}-${month}` : `${year}-${month}-${day}`
}

/** The key from Zotero or Better BibTeX, so documents that cite the paper keep working. */
export const citationKeyOf = ({ fields }: ZoteroItem): string | null =>
  fields.citationKey ?? /^citation key:\s*(\S+)/im.exec(fields.extra ?? '')?.[1] ?? null
