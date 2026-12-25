import type { MetadataRecord, Paper } from '../../shared/entities'
import type { AuthorEntry, CommandInput } from '../../shared/commands'
import { parseIdentifier } from '../../shared/identifiers'
import {
  BIB_FIELDS,
  LOCKABLE_FIELDS,
  type AuthorRecord,
  type BibField,
  type BibValues
} from '../../shared/metadata'
import { truncate } from '../../shared/text'
import { decodeRow } from '../db/row-codec'
import { mergeRecords } from '../metadata/merge'
import type { FetchedRecord } from '../metadata/metadata-source'
import { author } from '../metadata/normalize'
import {
  FieldOrigins,
  findOrAddPerson,
  findOrAddVenue,
  setAuthors,
  usualAuthorOrder
} from './bibliography'
import type { Command, CommandContext } from './command'
import type { RowPatch } from './row-writer'

interface ApplyInput {
  paperId: string
  records: FetchedRecord[]
  /** The user picked another match: values from the previous one must not stay behind. */
  replace: boolean
}

/** Fills in what sources say. Locked fields are left alone. */
export const applyMetadata: Command<ApplyInput, null> = {
  name: 'metadata.apply',
  label: ({ records }) =>
    `Fill in metadata of "${truncate(records[0]?.record.values.title ?? 'paper', 40)}"`,
  apply(context, { paperId, records, replace }) {
    const { rows, now } = context
    const paper = rows.get('papers', paperId)
    const merged = mergeRecords(records.map(({ record }) => record))
    const origins = new FieldOrigins(context, paperId)
    const patch: RowPatch<'papers'> = { metadataState: 'found' }

    for (const field of BIB_FIELDS) {
      if (origins.isLocked(field)) continue
      const found = merged.values[field]
      if (found) {
        Object.assign(patch, { [field]: found.value })
        origins.set(field, found.source)
      } else if (replace && origins.isFetched(field)) {
        patch[field] = null
        origins.clear(field)
      }
    }
    if (patch.citationCount != null) patch.citationCountAt = now()

    if (merged.authors && !origins.isLocked('authors')) {
      setAuthors(context, paperId, merged.authors.value.map(toEntry(context)))
      origins.set('authors', merged.authors.source)
    }
    if (merged.venue && !origins.isLocked('venue')) {
      patch.venueId = findOrAddVenue(context, merged.venue.value)
      origins.set('venue', merged.venue.source)
      if (paper.authorOrder === 'unknown') patch.authorOrder = usualAuthorOrder(merged.venue.value)
    }
    rows.update('papers', paperId, patch)
    keepRawAnswers(context, paperId, records)
    return null
  }
}

const toEntry =
  (context: CommandContext) =>
  (record: AuthorRecord): AuthorEntry & { personId: string } => ({
    personId: findOrAddPerson(context, record),
    name: record.name,
    affiliation: record.affiliation,
    isCorresponding: false,
    isEqualContribution: false
  })

function keepRawAnswers(
  { rows, db, now }: CommandContext,
  paperId: string,
  records: readonly FetchedRecord[]
): void {
  const saved = db.prepare(
    'SELECT * FROM metadata_records WHERE paper_id = ? AND source = ? AND deleted_at IS NULL'
  )
  for (const { record, raw } of records) {
    const values = { externalId: record.externalId, fetchedAt: now(), raw }
    const current = saved.get(paperId, record.source)
    if (current) {
      rows.update('metadata_records', decodeRow<MetadataRecord>(current).id, values)
    } else {
      rows.insert('metadata_records', { ...values, paperId, source: record.source })
    }
  }
}

/** Everything the user changes in one go. Changed fields get locked. */
export const editMetadata: Command<CommandInput<'metadata.edit'>, null> = {
  name: 'metadata.edit',
  label: 'Edit metadata',
  apply(context, { paperId, values = {}, authors, venue }) {
    const { rows } = context
    const paper = rows.get('papers', paperId)
    const origins = new FieldOrigins(context, paperId)
    const patch: RowPatch<'papers'> = {}

    for (const field of BIB_FIELDS) {
      if (!Object.hasOwn(values, field)) continue
      const value = cleanValue(field, values[field])
      if (value === paper[field]) continue
      Object.assign(patch, { [field]: value })
      origins.set(field, 'manual', true)
    }
    if (authors) {
      const named = authors.filter(({ name }) => name.trim() !== '')
      setAuthors(
        context,
        paperId,
        named.map((entry) => ({
          ...entry,
          name: entry.name.trim(),
          personId: entry.personId ?? findOrAddPerson(context, author(entry.name))
        }))
      )
      origins.set('authors', 'manual', true)
    }
    if (venue !== undefined) {
      const name = venue?.trim()
      patch.venueId = name
        ? findOrAddVenue(context, { name, abbreviation: null, type: null, issn: null })
        : null
      origins.set('venue', 'manual', true)
    }
    const title = patch.title === undefined ? paper.title : patch.title
    if (title !== null) patch.metadataState = 'found'
    rows.update('papers', paperId, patch)
    return null
  }
}

/** Empty text means "no value". Ids are accepted as URLs too. */
function cleanValue(field: BibField, value: BibValues[BibField]): Paper[BibField] {
  if (value === undefined || value === null) return null
  if (typeof value === 'number') return Number.isInteger(value) ? value : null
  const text = value.trim()
  if (text === '') return null
  if (field === 'doi') return parseIdentifier(text)?.doi ?? text
  if (field === 'arxivId') return parseIdentifier(text)?.arxivId ?? text
  return text
}

export const lockField: Command<CommandInput<'metadata.lock'>, null> = {
  name: 'metadata.lock',
  label: ({ locked }) => (locked ? 'Lock field' : 'Unlock field'),
  apply(context, { paperId, field, locked }) {
    if (!LOCKABLE_FIELDS.includes(field)) throw new Error(`Unknown field: ${field}`)
    new FieldOrigins(context, paperId).setLock(field, locked)
    return null
  }
}

/** The user would rather have blanks than guesses. */
export const keepMetadataEmpty: Command<CommandInput<'metadata.keepEmpty'>, null> = {
  name: 'metadata.keepEmpty',
  label: 'Keep metadata empty',
  apply({ rows }, { paperId }) {
    rows.update('papers', paperId, { metadataState: 'kept_empty' })
    return null
  }
}
