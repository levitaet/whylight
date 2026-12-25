import type { CommandInput } from '../../shared/commands'
import type { Person, UserRows, Venue } from '../../shared/entities'
import type { Command, CommandContext } from './command'
import { pick } from './pick'

const PERSON_FIELDS = [
  'name',
  'familyName',
  'orcid',
  'dblpId',
  'homepage',
  'affiliation',
  'notes'
] as const
const VENUE_FIELDS = [
  'name',
  'abbreviation',
  'type',
  'publisher',
  'issn',
  'website',
  'rank',
  'notes'
] as const

export const updatePerson: Command<CommandInput<'person.update'>, null> = {
  name: 'person.update',
  label: 'Edit author',
  apply({ rows }, { id, patch }) {
    rows.update('people', id, pick(patch, PERSON_FIELDS))
    return null
  }
}

/** Two entries for one person become one. The other names stay as spellings of theirs. */
export const mergePeople: Command<CommandInput<'person.merge'>, null> = {
  name: 'person.merge',
  label: 'Merge authors',
  apply(context, { keepId, mergeId }) {
    const { rows } = context
    const [kept, merged] = pairOf(context, 'people', keepId, mergeId)
    repoint(context, 'paper_authors', 'person_id', 'personId', keepId, mergeId)
    rows.update('people', keepId, {
      ...fillGaps(kept, merged, ['orcid', 'dblpId', 'openalexId', 'homepage', 'affiliation']),
      notes: joinNotes(kept, merged),
      nameVariants: otherNames(kept.name, [
        ...kept.nameVariants,
        merged.name,
        ...merged.nameVariants
      ])
    })
    rows.remove('people', mergeId)
    return null
  }
}

export const updateVenue: Command<CommandInput<'venue.update'>, null> = {
  name: 'venue.update',
  label: 'Edit venue',
  apply({ rows }, { id, patch }) {
    rows.update('venues', id, pick(patch, VENUE_FIELDS))
    return null
  }
}

export const mergeVenues: Command<CommandInput<'venue.merge'>, null> = {
  name: 'venue.merge',
  label: 'Merge venues',
  apply(context, { keepId, mergeId }) {
    const { rows } = context
    const [kept, merged] = pairOf(context, 'venues', keepId, mergeId)
    repoint(context, 'papers', 'venue_id', 'venueId', keepId, mergeId)
    rows.update('venues', keepId, {
      ...fillGaps(kept, merged, ['abbreviation', 'type', 'publisher', 'issn', 'website', 'rank']),
      notes: joinNotes(kept, merged),
      aliases: otherNames(kept.name, [...kept.aliases, merged.name, ...merged.aliases])
    })
    rows.remove('venues', mergeId)
    return null
  }
}

function pairOf<T extends 'people' | 'venues'>(
  { rows }: CommandContext,
  table: T,
  keepId: string,
  mergeId: string
): [kept: UserRows[T], merged: UserRows[T]] {
  if (keepId === mergeId) throw new Error('Choose two different entries to merge')
  return [rows.get(table, keepId), rows.get(table, mergeId)]
}

/** Includes papers in the trash, so they come back with the right author or venue. */
function repoint(
  { rows, db }: CommandContext,
  table: 'paper_authors' | 'papers',
  column: string,
  field: 'personId' | 'venueId',
  keepId: string,
  mergeId: string
): void {
  const ids = db.prepare(`SELECT id FROM ${table} WHERE ${column} = ?`).pluck().all(mergeId)
  for (const id of ids as string[]) rows.update(table, id, { [field]: keepId })
}

function fillGaps<T extends object, K extends keyof T>(
  kept: T,
  other: T,
  fields: readonly K[]
): Pick<T, K> {
  const filled = pick(kept, fields)
  for (const field of fields) filled[field] ??= other[field]
  return filled
}

const joinNotes = (a: Person | Venue, b: Person | Venue): string | null =>
  [a.notes, b.notes].filter(Boolean).join('\n\n') || null

const otherNames = (name: string, names: readonly string[]): string[] =>
  [...new Set(names)].filter((other) => other !== name)
