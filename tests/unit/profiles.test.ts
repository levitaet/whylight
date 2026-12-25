import { describe, expect, it } from 'vitest'
import { applyMetadata } from '../../src/main/commands/metadata-commands'
import { getPerson, getVenue, listPeople, listVenues } from '../../src/main/db/queries/profiles'
import { author } from '../../src/main/metadata/normalize'
import type { AuthorRecord, VenueRecord } from '../../src/shared/metadata'
import { createTestLibrary, type TestLibrary } from '../helpers/database'
import { fetched, record } from '../helpers/metadata'
import { runByName } from '../../src/main/commands/registry'
import { importPapers } from '../../src/main/commands/file-commands'

const NO_IDS = { doi: null, arxivId: null, arxivVersion: null }

/** Adds a paper with this metadata and returns its id. */
function addPaper(
  { bus }: TestLibrary,
  authors: AuthorRecord[],
  venue: VenueRecord | null = null
): string {
  const file = {
    sha256: 'x',
    fileName: 'x.pdf',
    originalName: 'x.pdf',
    sizeBytes: 1,
    pageCount: 1,
    hasText: true
  }
  const [{ paperId }] = bus.execute(importPapers, [{ file, ids: NO_IDS }])
  const records = [fetched(record('crossref', {}, { authors, venue }))]
  bus.execute(applyMetadata, { paperId, records, replace: false })
  return paperId
}

const names = ({ db }: TestLibrary): string[] => listPeople(db).map(({ name }) => name)
const venue = (name: string, rest: Partial<VenueRecord> = {}): VenueRecord => ({
  name,
  abbreviation: null,
  type: 'conference',
  issn: null,
  ...rest
})

describe('recognizing authors', () => {
  it('knows a person by ORCID or DBLP id, whatever the spelling', () => {
    const library = createTestLibrary()
    addPaper(library, [author('Jian Sun', { orcid: '1', dblpId: 'a' })])
    addPaper(library, [author('J. Sun', { orcid: '1' })])
    addPaper(library, [author('Sun Jian', { dblpId: 'a' })])
    const [person, ...others] = listPeople(library.db)
    expect(others).toEqual([])
    expect(getPerson(library.db, person.id)).toMatchObject({
      person: { name: 'Jian Sun', nameVariants: ['J. Sun', 'Sun Jian'] },
      papers: [{ position: 1, authorCount: 1 }, {}, {}]
    })
  })

  it('knows a full name without ids, but keeps namesakes with other ids apart', () => {
    const library = createTestLibrary()
    addPaper(library, [author('Zoë Ruiz')])
    addPaper(library, [author('Zoe Ruiz', { orcid: '1' })])
    expect(names(library)).toEqual(['Zoë Ruiz'])
    addPaper(library, [author('Zoe Ruiz', { orcid: '2' })])
    expect(names(library)).toHaveLength(2)
  })

  it('never joins people by initials alone', () => {
    const library = createTestLibrary()
    addPaper(library, [author('J. Sun')])
    addPaper(library, [author('J. Sun')])
    expect(names(library)).toHaveLength(2)
  })
})

describe('merging', () => {
  it('moves papers to the kept author and fills gaps, and undo splits them again', () => {
    const library = createTestLibrary()
    const { db, bus } = library
    addPaper(library, [author('A. Bell', { affiliation: 'Lab' }), author('Ravi Okafor')])
    addPaper(library, [author('Ana Bell')])
    const idOf = (name: string): string => listPeople(db).find((p) => p.name === name)!.id
    const [keepId, mergeId] = [idOf('Ana Bell'), idOf('A. Bell')]

    runByName(bus, 'person.merge', { keepId, mergeId })
    expect(getPerson(db, keepId)).toMatchObject({
      person: { affiliation: 'Lab', nameVariants: ['A. Bell'] },
      papers: [{}, {}]
    })
    expect(names(library)).toEqual(['Ana Bell', 'Ravi Okafor'])
    // The next paper by the other spelling's owner lands on the kept entry when names are full.
    bus.undo()
    expect(names(library)).toHaveLength(3)
    expect(() => runByName(bus, 'person.merge', { keepId, mergeId: keepId })).toThrow()
  })
})

describe('recognizing venues', () => {
  it('joins the long and the short name of one conference', () => {
    const library = createTestLibrary()
    addPaper(library, [], venue('Conference on Vision', { abbreviation: 'CV' }))
    addPaper(library, [], venue('CV', { abbreviation: 'CV' }))
    addPaper(library, [], venue('conference on vision'))
    const [found, ...others] = listVenues(library.db)
    expect(others).toEqual([])
    expect(getVenue(library.db, found.id)).toMatchObject({
      venue: { name: 'Conference on Vision', aliases: ['CV'] },
      papers: [{}, {}, {}]
    })
  })

  it('suggests alphabetical author order for theory venues only', () => {
    const library = createTestLibrary()
    const orderAt = (abbreviation: string): unknown => {
      const id = addPaper(library, [], venue(`Conf ${abbreviation}`, { abbreviation }))
      return library.db.prepare('SELECT author_order FROM papers WHERE id = ?').pluck().get(id)
    }
    expect(orderAt('STOC')).toBe('alphabetical')
    expect(orderAt('CVPR')).toBe('unknown')
  })
})
