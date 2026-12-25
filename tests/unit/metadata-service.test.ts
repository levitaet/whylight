import { describe, expect, it, vi } from 'vitest'
import { RetryLaterError } from '../../src/main/jobs/job-queue'
import { SourceUnavailableError } from '../../src/main/metadata/http-client'
import type { HeaderReader } from '../../src/main/metadata/metadata-source'
import type { MetadataService } from '../../src/main/metadata/metadata-service'
import { author } from '../../src/main/metadata/normalize'
import { getPaper } from '../../src/main/db/queries/papers'
import type { MetadataState } from '../../src/shared/entities'
import type { AuthorRecord, SourceRecord } from '../../src/shared/metadata'
import type { PaperDetail } from '../../src/shared/views'
import { createLibrary, type LibraryHarness } from '../helpers/library'
import { createMetadata, FakeSource, fetched, LANTERNS, record } from '../helpers/metadata'

interface Scene extends LibraryHarness {
  paperId: string
  metadata: MetadataService
  detail(): PaperDetail
  state(): MetadataState
}

async function scene(fixture: string, ...sources: FakeSource[]): Promise<Scene> {
  const library = createLibrary()
  const { paperId } = await library.importFixture(fixture)
  const metadata = createMetadata(library, sources)
  const detail = (): PaperDetail => getPaper(library.db, paperId, () => false)
  return { ...library, paperId, metadata, detail, state: () => detail().paper.metadataState }
}

/** What lanterns-v1.pdf has printed on it. */
const idsOfLanterns = async (): Promise<{ doi: string; arxivId: string }> => {
  const { detail } = await scene('lanterns-v1.pdf')
  const { doi, arxivId } = detail().paper
  return { doi: doi!, arxivId: arxivId! }
}

describe('automatic lookup', () => {
  it('fills in a paper by its ids and remembers where each field came from', async () => {
    const { doi, arxivId } = await idsOfLanterns()
    const { metadata, paperId, detail } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [record('crossref', { doi, year: 2024 })]),
      new FakeSource('arxiv', [record('arxiv', { arxivId, abstract: 'We follow forty readers' })])
    )
    await metadata.lookUp(paperId)
    const { paper, authors, fieldSources } = detail()
    expect(paper).toMatchObject({
      title: LANTERNS,
      year: 2024,
      abstract: 'We follow forty readers',
      metadataState: 'found'
    })
    expect(authors.map(({ printedName }) => printedName)).toEqual([
      'Ada Moreno',
      'Ravi Okafor',
      'Lin Petersen'
    ])
    const sourceOf = Object.fromEntries(fieldSources.map(({ field, source }) => [field, source]))
    expect(sourceOf).toMatchObject({ title: 'crossref', abstract: 'arxiv', authors: 'crossref' })
  })

  it('finds the published version of a preprint, but not a namesake by other people', async () => {
    const { arxivId } = await idsOfLanterns()
    const lookUpWith = async (authors?: AuthorRecord[]): Promise<PaperDetail> => {
      const published = record(
        'crossref',
        { doi: '10.1/published', year: 2025 },
        authors && { authors }
      )
      const { metadata, paperId, db, detail } = await scene(
        'lanterns-v1.pdf',
        new FakeSource('crossref', [published]),
        new FakeSource('arxiv', [record('arxiv', { arxivId, year: 2024, abstract: 'Text' })])
      )
      db.prepare('UPDATE papers SET doi = NULL').run()
      await metadata.lookUp(paperId)
      return detail()
    }
    expect((await lookUpWith()).paper).toMatchObject({
      doi: '10.1/published',
      arxivId,
      year: 2025,
      abstract: 'Text'
    })
    expect((await lookUpWith([author('Someone Else')])).paper).toMatchObject({
      doi: null,
      year: 2024
    })
  })

  it('asks a slow source once per paper', async () => {
    const { arxivId } = await idsOfLanterns()
    const slow = new FakeSource('arxiv', [record('arxiv', { arxivId })], true)
    const { metadata, paperId, db, detail } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [record('crossref', { doi: '10.1/published' })]),
      slow
    )
    db.prepare('UPDATE papers SET doi = NULL').run()
    await metadata.lookUp(paperId)
    expect(detail().paper).toMatchObject({ doi: '10.1/published', arxivId })
    expect(slow.requests).toBe(1)
  })

  it('searches a slow source when the others find nothing alike', async () => {
    const slow = new FakeSource('arxiv', [record('arxiv')], true)
    const { metadata, paperId } = await scene('tides.pdf', new FakeSource('crossref'), slow)
    expect((await metadata.search(paperId, LANTERNS)).candidates).toHaveLength(1)
  })

  it('does not trust an id that belongs to another paper', async () => {
    const { doi } = await idsOfLanterns()
    const other = record('crossref', { doi, title: 'Soil Chemistry of the Northern Plains' })
    const { metadata, paperId, detail, state } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [other])
    )
    await metadata.lookUp(paperId)
    expect(state()).toBe('needs_review')
    expect(detail().paper.title).toBeNull()
  })

  it('searches by title when there is no id, and accepts only a safe match', async () => {
    const plain = await scene('tides.pdf')
    const { titleGuess, pages } = await readTides()
    const words = pages[0].split(/\s+/)
    const title = titleGuess!
    const withAuthor = record('crossref', { title }, { authors: [author(words.at(-1)!)] })
    const stranger = record('crossref', { title }, { authors: [author('Nobody Printedhere')] })
    expect(plain.detail().paper.doi).toBeNull()

    const safe = await scene('tides.pdf', new FakeSource('crossref', [withAuthor]))
    await safe.metadata.lookUp(safe.paperId)
    expect(safe.state()).toBe('found')

    const unsafe = await scene('tides.pdf', new FakeSource('crossref', [stranger]))
    await unsafe.metadata.lookUp(unsafe.paperId)
    expect(unsafe.state()).toBe('needs_review')
  })

  it('says so when nobody knows the paper, and guesses nothing', async () => {
    const { metadata, paperId, detail, state, bus } = await scene(
      'tides.pdf',
      new FakeSource('crossref'),
      new FakeSource('dblp')
    )
    const { undo } = bus.undoState()
    await metadata.lookUp(paperId)
    expect(state()).toBe('not_found')
    expect(detail().paper.title).toBeNull()
    // "Nothing was found" is not something to undo.
    expect(bus.undoState().undo).toBe(undo)
  })

  it('waits when offline, but not when only one source is down', async () => {
    const sources = ['crossref', 'dblp', 'openalex'].map((id) => new FakeSource(id as 'dblp'))
    const { metadata, paperId, state } = await scene('tides.pdf', ...sources)
    for (const source of sources) source.isDown = true
    await expect(metadata.lookUp(paperId)).rejects.toThrow(RetryLaterError)
    expect(state()).toBe('pending')
    sources[0].isDown = false
    sources[1].isDown = false
    await metadata.lookUp(paperId)
    expect(state()).toBe('not_found')
  })

  it('asks for a choice after undo, instead of filling it in again', async () => {
    const { doi } = await idsOfLanterns()
    const { metadata, paperId, bus, detail, state } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [record('crossref', { doi })])
    )
    await metadata.lookUp(paperId)
    expect(bus.undo()).toMatch(/^Fill in metadata of "Lanterns/)
    expect(detail()).toMatchObject({ paper: { title: null }, authors: [], fieldSources: [] })
    expect(state()).toBe('needs_review')
  })

  it('ignores papers that were deleted in the meantime', async () => {
    const { metadata, paperId, run, state } = await scene('tides.pdf')
    run('paper.remove', { ids: [paperId] })
    await metadata.lookUp(paperId)
    expect(state()).toBe('pending')
  })
})

describe('what the user typed', () => {
  it('survives a later lookup until it is unlocked', async () => {
    const { doi } = await idsOfLanterns()
    const { metadata, paperId, run, detail } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [record('crossref', { doi, year: 2024 })])
    )
    const mine = { personId: null, affiliation: null, isCorresponding: false }
    run('metadata.edit', {
      paperId,
      values: { year: 1999, title: LANTERNS },
      authors: [{ ...mine, name: 'Me Myself', isEqualContribution: false }],
      venue: 'My Notebook'
    })
    await metadata.lookUp(paperId)
    expect(detail()).toMatchObject({
      paper: { year: 1999 },
      authors: [{ printedName: 'Me Myself' }],
      venue: { name: 'My Notebook' }
    })

    run('metadata.lock', { paperId, field: 'year', locked: false })
    await metadata.lookUp(paperId)
    expect(detail().paper.year).toBe(2024)
    expect(detail().authors).toHaveLength(1)
  })

  it('locks a field that was emptied on purpose', async () => {
    const { doi } = await idsOfLanterns()
    const { metadata, paperId, run, detail } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [record('crossref', { doi, volume: '7' })])
    )
    await metadata.lookUp(paperId)
    run('metadata.edit', { paperId, values: { volume: '  ' } })
    await metadata.lookUp(paperId)
    expect(detail().paper.volume).toBeNull()
  })
})

describe('choosing a match', () => {
  it('replaces the previous match completely, except locked fields', async () => {
    const first = record('crossref', { doi: '10.1/first', volume: '3', pages: '1-2' })
    const second = record('dblp', { title: 'Another Paper', doi: '10.1/second', year: 2020 })
    const { metadata, paperId, run, detail } = await scene(
      'tides.pdf',
      new FakeSource('crossref', [first]),
      new FakeSource('dblp', [second])
    )
    const { candidates } = await metadata.search(paperId, LANTERNS)
    expect(candidates).toMatchObject([{ record: { source: 'crossref' }, score: 1 }])
    await metadata.search(paperId, 'Another Paper')

    await metadata.choose(paperId, 'crossref', first.externalId)
    run('metadata.edit', { paperId, values: { pages: '10-20' } })
    await metadata.choose(paperId, 'dblp', second.externalId)
    expect(detail().paper).toMatchObject({
      title: 'Another Paper',
      doi: '10.1/second',
      year: 2020,
      volume: null,
      pages: '10-20'
    })
  })

  it('leaves out matches that are nothing alike, except what the ids of the paper led to', async () => {
    const { doi } = await idsOfLanterns()
    const other = record('crossref', { doi, title: 'Soil Chemistry of the Northern Plains' })
    const withId = await scene('lanterns-v1.pdf', new FakeSource('crossref', [other]))
    expect((await withId.metadata.search(withId.paperId)).candidates).toHaveLength(1)

    const without = await scene('tides.pdf', new FakeSource('crossref', [other]))
    expect((await without.metadata.search(without.paperId)).candidates).toEqual([])
    await without.metadata.lookUp(without.paperId)
    expect(without.state()).toBe('not_found')
  })

  it('offers the same work once', async () => {
    const doi = '10.1/same'
    const { metadata, paperId } = await scene(
      'tides.pdf',
      new FakeSource('crossref', [record('crossref', { doi })]),
      new FakeSource('openalex', [record('openalex', { doi })])
    )
    expect((await metadata.search(paperId, LANTERNS)).candidates).toHaveLength(1)
  })

  it('accepts a typed identifier, and says when nobody knows it', async () => {
    const { metadata, paperId, detail } = await scene(
      'tides.pdf',
      new FakeSource('crossref', [record('crossref', { doi: '10.1234/abc' })])
    )
    expect(await metadata.useIdentifier(paperId, 'https://doi.org/10.1234/ABC')).toBe(true)
    expect(detail().paper.title).toBe(LANTERNS)
    expect(await metadata.useIdentifier(paperId, '10.1234/unknown')).toBe(false)
    await expect(metadata.useIdentifier(paperId, 'hello')).rejects.toThrow('not a DOI')
  })

  it('lists what other sources say, from their saved answers', async () => {
    const { doi } = await idsOfLanterns()
    const { metadata, paperId } = await scene(
      'lanterns-v1.pdf',
      new FakeSource('crossref', [record('crossref', { doi, year: 2024 })]),
      new FakeSource('openalex', [record('openalex', { doi, year: 2023 })])
    )
    await metadata.lookUp(paperId)
    expect(metadata.alternatives(paperId)).toEqual([
      { field: 'year', source: 'openalex', value: '2023' }
    ])
  })
})

async function readTides(): Promise<{ titleGuess: string | null; pages: string[] }> {
  const { createPdfReader, fixture } = await import('../helpers/pdf')
  return createPdfReader().analyze(fixture('tides.pdf'))
}

describe('papers that only GROBID can read', () => {
  const header = (values: SourceRecord['values']): HeaderReader => ({
    id: 'grobid',
    read: vi.fn(async () => fetched(record('grobid', values))),
    parse: (raw) => raw as SourceRecord
  })

  /** A paper without ids whose title could not be guessed from the PDF. */
  async function unreadable(
    headerReader: HeaderReader,
    ...sources: FakeSource[]
  ): Promise<{ paper: PaperDetail['paper']; metadata: MetadataService; paperId: string }> {
    const library = createLibrary()
    const { paperId } = await library.importFixture('lanterns-v1.pdf')
    library.db
      .prepare(`UPDATE papers SET doi = NULL, arxiv_id = NULL, title = 'Microsoft Word - draft7'`)
      .run()
    const metadata = createMetadata(library, sources, headerReader)
    await metadata.lookUp(paperId)
    return { paper: getPaper(library.db, paperId, () => false).paper, metadata, paperId }
  }

  it('looks the paper up again by the DOI that GROBID found', async () => {
    const { paper } = await unreadable(
      header({ doi: '10.1/x' }),
      new FakeSource('crossref', [record('crossref', { doi: '10.1/x', year: 2024 })])
    )
    expect(paper).toMatchObject({ title: LANTERNS, year: 2024, metadataState: 'found' })
  })

  it('uses what GROBID read when nobody else knows the paper', async () => {
    const { paper, metadata, paperId } = await unreadable(
      header({ year: 2023 }),
      new FakeSource('crossref')
    )
    expect(paper).toMatchObject({ title: LANTERNS, year: 2023, metadataState: 'found' })
    expect(metadata.alternatives(paperId)).toEqual([])
  })

  it('does not trust a title that is not on the first page', async () => {
    const { paper } = await unreadable(header({ title: 'Tide Tables' }), new FakeSource('crossref'))
    expect(paper.metadataState).toBe('not_found')
  })

  it('finishes the lookup without GROBID when it is down', async () => {
    const down: HeaderReader = {
      ...header({}),
      read: () => Promise.reject(new SourceUnavailableError('localhost could not be reached'))
    }
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {})
    const { paper } = await unreadable(down, new FakeSource('crossref'))
    expect(paper.metadataState).toBe('not_found')
  })

  it('is not asked when the free sources know the paper', async () => {
    const reader = header({})
    const { arxivId } = await idsOfLanterns()
    const library = createLibrary()
    const { paperId } = await library.importFixture('lanterns-v1.pdf')
    const known = new FakeSource('arxiv', [record('arxiv', { arxivId })])
    await createMetadata(library, [known], reader).lookUp(paperId)
    expect(reader.read).not.toHaveBeenCalled()
  })
})
