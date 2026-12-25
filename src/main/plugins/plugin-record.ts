import type { VenueType } from '../../shared/entities'
import {
  BIB_FIELDS,
  type AuthorRecord,
  type BibField,
  type BibValues,
  type SourceId,
  type SourceRecord
} from '../../shared/metadata'
import { author, known, plainText, publisherIds, venue } from '../metadata/normalize'

type Json = Record<string, unknown>

const NUMBERS: readonly BibField[] = ['year', 'arxivVersion', 'citationCount']
const AUTHOR_DETAILS = ['familyName', 'affiliation', 'orcid', 'openalexId', 'dblpId'] as const
const VENUE_TYPES: readonly VenueType[] = [
  'conference',
  'journal',
  'preprint',
  'workshop',
  'book',
  'other'
]

/** Reads what a plug-in says about a paper. Takes only what has the right form, and cleans it. */
export function readRecord(source: SourceId, raw: unknown): SourceRecord {
  const json = asObject(raw)
  const id = json['id']
  if (typeof id !== 'string' && typeof id !== 'number') throw new Error('A record has no "id"')

  const values = Object.fromEntries(BIB_FIELDS.map((field) => [field, readField(json, field)]))
  const place = asObject(json['venue'])
  const type = VENUE_TYPES.find((known) => known === place['type'])
  return {
    source,
    externalId: String(id),
    values: known({ ...(values as BibValues), ...idsIn(json) }),
    authors: Array.isArray(json['authors']) ? json['authors'].flatMap(readAuthor) : [],
    venue: venue(text(place['name']), {
      ...(type && { type }),
      ...(text(place['abbreviation']) && { abbreviation: text(place['abbreviation']) }),
      issn: text(place['issn'])
    })
  }
}

const asObject = (value: unknown): Json =>
  typeof value === 'object' && value !== null ? (value as Json) : {}

const text = (value: unknown): string | null =>
  typeof value === 'string' ? plainText(value) : null

function readField(json: Json, field: BibField): string | number | null {
  const value = json[field]
  if (NUMBERS.includes(field)) return Number.isInteger(value) ? (value as number) : null
  return text(value)
}

/** A DOI may come as a link, and arXiv's own DOIs become arXiv ids. */
function idsIn(json: Json): BibValues {
  const { doi, arxivId } = publisherIds(text(json['doi']))
  return { doi: doi ?? null, ...(arxivId && { arxivId }) }
}

function readAuthor(value: unknown): AuthorRecord[] {
  const json = typeof value === 'string' ? { name: value } : asObject(value)
  const name = text(json['name'])
  if (!name) return []
  const details = AUTHOR_DETAILS.flatMap((key) => {
    const detail = text(json[key])
    return detail ? [[key, detail]] : []
  })
  return [author(name, Object.fromEntries(details))]
}
