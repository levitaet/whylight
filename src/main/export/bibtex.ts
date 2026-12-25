import type { Paper, Venue } from '../../shared/entities'

export interface Citation {
  paper: Paper
  authors: string[]
  venue: Venue | null
}

type EntryType = 'article' | 'inproceedings' | 'book' | 'incollection' | 'phdthesis' | 'misc'

/** Entry types by what the sources call the work. The venue decides for anything else. */
const TYPES: Record<string, EntryType> = {
  'journal-article': 'article',
  'proceedings-article': 'inproceedings',
  book: 'book',
  monograph: 'book',
  'book-chapter': 'incollection',
  dissertation: 'phdthesis',
  preprint: 'misc',
  'posted-content': 'misc'
}
const TYPES_BY_VENUE: Record<NonNullable<Venue['type']>, EntryType> = {
  journal: 'article',
  conference: 'inproceedings',
  workshop: 'inproceedings',
  book: 'incollection',
  preprint: 'misc',
  other: 'misc'
}

/** One entry per paper. Every paper needs its citation key first. */
export function toBibtex(citations: readonly Citation[]): string {
  return citations.map(entry).join('\n')
}

function entry({ paper, authors, venue }: Citation): string {
  const type =
    (venue?.type && venue.type !== 'other' ? TYPES_BY_VENUE[venue.type] : undefined) ??
    TYPES[paper.paperType ?? ''] ??
    'misc'
  const venueField = {
    article: 'journal',
    inproceedings: 'booktitle',
    incollection: 'booktitle',
    book: 'series',
    phdthesis: 'school',
    misc: 'howpublished'
  }[type]
  const isPreprint = paper.arxivId !== null && type === 'misc'
  const title = [paper.title, paper.subtitle].filter(Boolean).join(': ')
  const fields: [string, string | number | null | undefined][] = [
    // The inner braces keep the capitals, which many styles would remove.
    ['title', title && `{${escape(title)}}`],
    ['author', authors.map(escape).join(' and ')],
    ['year', paper.year],
    [venueField, isPreprint ? null : venue && escape(venue.name)],
    ['volume', escaped(paper.volume)],
    ['number', escaped(paper.issue)],
    ['pages', paper.pages?.replace(/\s*[-–—]+\s*/g, '--')],
    ['publisher', escaped(paper.publisher)],
    ['doi', paper.doi],
    ['isbn', paper.isbn],
    ['eprint', paper.arxivId],
    ['archiveprefix', paper.arxivId && 'arXiv'],
    ['url', paper.doi ? null : paper.url]
  ]
  const lines = fields
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([name, value]) => `  ${name} = {${value}},`)
  return `@${type}{${paper.citationKey},\n${lines.join('\n')}\n}\n`
}

const escaped = (text: string | null): string | null => text && escape(text)

const SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}'
}

function escape(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\{}~^&%$#_]/g, (character) => SPECIAL[character] ?? `\\${character}`)
}
