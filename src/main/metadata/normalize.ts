import type { VenueType } from '../../shared/entities'
import { parseIdentifier, type PaperIds } from '../../shared/identifiers'
import type { AuthorRecord, BibValues, VenueRecord } from '../../shared/metadata'

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

/** Plain text from the HTML, JATS and stray whitespace sources put in titles and abstracts. */
export function plainText(value: string | null | undefined): string | null {
  if (!value) return null
  const text = value
    .replace(/<jats:title>[^<]*<\/jats:title>/g, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/&(#x?[\da-f]+|[a-z]+);/gi, (entity, name: string) => {
      if (!name.startsWith('#')) return ENTITIES[name.toLowerCase()] ?? entity
      const code =
        name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))
      return Number.isInteger(code) && code <= 0x10ffff ? String.fromCodePoint(code) : entity
    })
    .replace(/\s+/g, ' ')
    .trim()
  return text === '' ? null : text
}

export function author(name: string, details: Partial<AuthorRecord> = {}): AuthorRecord {
  const clean = readableName(plainText(name) ?? name)
  return {
    name: clean,
    familyName: clean.replace(/,.*$/, '').split(' ').at(-1) ?? null,
    affiliation: null,
    orcid: null,
    openalexId: null,
    dblpId: null,
    ...details
  }
}

/** "He, Kaiming" is Kaiming He, and "Aidan N.Gomez" lost a space. */
function readableName(name: string): string {
  const [last, first, ...more] = name.split(/\s*,\s*/)
  // "Jr." and other suffixes also follow a comma.
  const isReversed = first && more.length === 0 && !/^(jr|sr|i{2,3}|iv|ph\.?d)\.?$/i.test(first)
  return (isReversed ? `${first} ${last}` : name).replace(/(\p{Lu}\.)(?=\p{Lu}\p{L})/gu, '$1 ')
}

/** arXiv registers a DOI for every preprint. It says no more than the arXiv id, so it becomes one. */
export function publisherIds(doi: string | null | undefined): Partial<PaperIds> {
  const ids = doi ? parseIdentifier(doi) : null
  if (!ids) return {}
  return ids.doi ? { doi: ids.doi } : { arxivId: ids.arxivId }
}

const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'for', 'in', 'of', 'on', 'the', 'to', 'with'])

function capitalized(name: string): string {
  if (name !== name.toLowerCase()) return name
  return name.replace(/\p{L}+/gu, (word, at: number) =>
    at > 0 && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1)
  )
}

/** "2016 IEEE Conference on Computer Vision (CVPR)" is the venue "IEEE Conference…", short "CVPR". */
export function venue(
  rawName: string | null | undefined,
  { type, abbreviation, issn }: Partial<Omit<VenueRecord, 'name'>> = {}
): VenueRecord | null {
  const plain = plainText(rawName)
  if (!plain) return null
  const full = capitalized(plain)
  const inParentheses = /\(([A-Z][A-Za-z0-9&/ -]{1,14})\)\s*$/.exec(full)?.[1]
  const name = full
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/^(proceedings of the|proceedings of|proc\. of the)\s+/i, '')
    .replace(/^(19|20)\d{2}\s+|\s+(19|20)\d{2}$/g, '')
    .replace(/^\d+(st|nd|rd|th)\s+/i, '')
  return {
    name: name || full,
    abbreviation: abbreviation ?? inParentheses?.replace(/\s*(19|20)\d{2}$/, '') ?? null,
    type: type ?? guessVenueType(full),
    issn: issn ?? null
  }
}

function guessVenueType(name: string): VenueType | null {
  if (/arxiv|biorxiv|medrxiv|preprint/i.test(name)) return 'preprint'
  if (/workshop/i.test(name)) return 'workshop'
  if (/conference|symposium|proceedings|congress/i.test(name)) return 'conference'
  if (/journal|transactions|letters|review/i.test(name)) return 'journal'
  return null
}

/** Drops empty values, so a source never erases what another one knows. */
export function known(values: { [F in keyof BibValues]: BibValues[F] | undefined }): BibValues {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value !== null && value !== undefined && value !== ''
    )
  )
}

export function isoDate(parts: readonly (number | undefined)[] | undefined): string | null {
  const [year, month, day] = parts ?? []
  if (!year) return null
  return [String(year), month, day]
    .filter((part) => part !== undefined)
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
}
