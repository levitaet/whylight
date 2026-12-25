import type { ExportedPaper } from '../../shared/plugins'
import { pick } from '../commands/pick'
import type { ReportData } from './report'

/** The plain form that plug-ins get, without Whylight's own ids. */
export function toExportedPaper({
  title,
  paper,
  authors,
  venue,
  kinds,
  highlights,
  notes
}: ReportData): ExportedPaper {
  const kindNames = new Map(kinds.map(({ id, name }) => [id, name]))
  return {
    ...pick(paper, [
      'year',
      'publishedOn',
      'paperType',
      'volume',
      'issue',
      'pages',
      'publisher',
      'doi',
      'arxivId',
      'isbn',
      'url',
      'abstract',
      'citationKey',
      'status'
    ]),
    title,
    authors,
    venue,
    notes: notes.map(({ body }) => body),
    highlights: highlights.map((highlight) => ({
      ...pick(highlight, ['reason', 'paraphrase', 'answer', 'page']),
      kind: kindNames.get(highlight.kindId) ?? '',
      quote: highlight.quoteExact
    }))
  }
}
