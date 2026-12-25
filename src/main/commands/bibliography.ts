import type { AuthorOrder, FieldSource, PaperAuthor, Person, Venue } from '../../shared/entities'
import type { AuthorEntry } from '../../shared/commands'
import type { AuthorRecord, FieldOrigin, LockableField, VenueRecord } from '../../shared/metadata'
import { decodeRows } from '../db/row-codec'
import { nameKey } from '../metadata/names'
import type { CommandContext } from './command'

/** Where each field of one paper came from, and which ones the user locked. */
export class FieldOrigins {
  private readonly origins: Map<string, FieldSource>

  constructor(
    private readonly context: CommandContext,
    private readonly paperId: string
  ) {
    const rows = context.db
      .prepare('SELECT * FROM field_sources WHERE paper_id = ? AND deleted_at IS NULL')
      .all(paperId)
    this.origins = new Map(decodeRows<FieldSource>(rows).map((row) => [row.field, row]))
  }

  isLocked(field: LockableField): boolean {
    return this.origins.get(field)?.locked ?? false
  }

  /** Fields that hold a value from a source, so another source may replace it. */
  isFetched(field: LockableField): boolean {
    const origin = this.origins.get(field)
    return origin !== undefined && !origin.locked && origin.source !== 'manual'
  }

  set(field: LockableField, source: FieldOrigin, locked = false): void {
    const { rows, now } = this.context
    const values = { source, locked, fetchedAt: now() }
    const current = this.origins.get(field)
    const row = current
      ? rows.update('field_sources', current.id, values)
      : rows.insert('field_sources', { ...values, paperId: this.paperId, field })
    this.origins.set(field, row)
  }

  /** Locks without changing the origin. A field nobody filled in is locked empty. */
  setLock(field: LockableField, locked: boolean): void {
    const current = this.origins.get(field)
    if (current) this.context.rows.update('field_sources', current.id, { locked })
    else if (locked) this.set(field, 'manual', true)
  }

  clear(field: LockableField): void {
    const current = this.origins.get(field)
    if (!current) return
    this.context.rows.remove('field_sources', current.id)
    this.origins.delete(field)
  }
}

/** Replaces a paper's author list, keeping the rows of authors who stay. */
export function setAuthors(
  { rows, db }: CommandContext,
  paperId: string,
  authors: readonly (AuthorEntry & { personId: string })[]
): void {
  const leftOver = decodeRows<PaperAuthor>(
    db
      .prepare(
        'SELECT * FROM paper_authors WHERE paper_id = ? AND deleted_at IS NULL ORDER BY position'
      )
      .all(paperId)
  )
  authors.forEach(({ personId, name, ...details }, index) => {
    const values = { ...details, personId, printedName: name, position: index + 1 }
    const same = leftOver.findIndex((row) => row.personId === personId)
    if (same === -1) rows.insert('paper_authors', { ...values, paperId })
    else rows.update('paper_authors', leftOver.splice(same, 1)[0].id, values)
  })
  for (const { id } of leftOver) rows.remove('paper_authors', id)
}

/**
 * Finds the person by id first. Without one, an identical full name counts as the same person,
 * unless their ORCID or DBLP ids say otherwise. Wrong guesses can be fixed by merging.
 */
export function findOrAddPerson({ rows, db }: CommandContext, author: AuthorRecord): string {
  const { name, familyName, affiliation, orcid, dblpId, openalexId } = author
  const people = decodeRows<Person>(
    db
      .prepare(
        `SELECT * FROM people WHERE deleted_at IS NULL
           AND (orcid = @orcid OR dblp_id = @dblpId OR openalex_id = @openalexId
             OR family_name = @familyName COLLATE NOCASE)`
      )
      .all({ orcid, dblpId, openalexId, familyName })
  )
  const conflicts = (person: Person): boolean =>
    differs(person.orcid, orcid) || differs(person.dblpId, dblpId)
  const match =
    people.find((person) => orcid !== null && person.orcid === orcid) ??
    people.find((person) => dblpId !== null && person.dblpId === dblpId) ??
    people.find((person) => openalexId !== null && person.openalexId === openalexId) ??
    people.find((person) => !conflicts(person) && isSameFullName(person, name))
  if (!match) return rows.insert('people', { ...author }).id

  const isNewSpelling = match.name !== name && !match.nameVariants.includes(name)
  rows.update('people', match.id, {
    orcid: match.orcid ?? orcid,
    dblpId: match.dblpId ?? dblpId,
    openalexId: match.openalexId ?? openalexId,
    affiliation: match.affiliation ?? affiliation,
    nameVariants: isNewSpelling ? [...match.nameVariants, name] : match.nameVariants
  })
  return match.id
}

const differs = (a: string | null, b: string | null): boolean => a !== null && b !== null && a !== b

function isSameFullName(person: Person, name: string): boolean {
  const key = nameKey(name)
  // "J. Sun" could be anyone.
  const isFullName = key.split(' ').filter((word) => word.length > 1).length >= 2
  return isFullName && [person.name, ...person.nameVariants].some((other) => nameKey(other) === key)
}

export function findOrAddVenue({ rows, db }: CommandContext, venue: VenueRecord): string {
  const venues = decodeRows<Venue>(
    db.prepare('SELECT * FROM venues WHERE deleted_at IS NULL').all()
  )
  const key = nameKey(venue.name)
  const abbreviation = venue.abbreviation && nameKey(venue.abbreviation)
  const match =
    venues.find((other) => [other.name, ...other.aliases].some((name) => nameKey(name) === key)) ??
    venues.find(
      (other) =>
        abbreviation !== null &&
        other.abbreviation !== null &&
        nameKey(other.abbreviation) === abbreviation &&
        !differs(other.type, venue.type)
    )
  if (!match) return rows.insert('venues', { ...venue }).id

  const isNewName = ![match.name, ...match.aliases].some((name) => nameKey(name) === key)
  rows.update('venues', match.id, {
    abbreviation: match.abbreviation ?? venue.abbreviation,
    type: match.type ?? venue.type,
    issn: match.issn ?? venue.issn,
    aliases: isNewName ? [...match.aliases, venue.name] : match.aliases
  })
  return match.id
}

/** Theory venues list authors alphabetically, so the order says nothing about credit. */
const ALPHABETICAL_VENUES = new Set(
  'stoc focs soda itcs icalp stacs esa socg ccc approx random ec crypto eurocrypt asiacrypt tcc podc'
    .split(' ')
    .concat('symposium on theory of computing', 'symposium on discrete algorithms')
)

export function usualAuthorOrder({ name, abbreviation }: VenueRecord): AuthorOrder {
  const names = [name, abbreviation ?? ''].map(nameKey)
  return names.some((key) => ALPHABETICAL_VENUES.has(key)) ? 'alphabetical' : 'unknown'
}
