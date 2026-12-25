import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { editDistance } from '../../src/main/search/edit-distance'
import { bestPassage, MATCH_END, MATCH_START, readMarks } from '../../src/main/search/excerpt'
import { SearchService } from '../../src/main/search/search-service'
import { parseTerms } from '../../src/main/search/text-query'
import type {
  Facet,
  FacetId,
  SearchFilters,
  SearchResults,
  TextPart
} from '../../src/shared/search'
import type { AuthorEntry } from '../../src/shared/commands'
import { createLibrary, type LibraryHarness } from '../helpers/library'

const plain = (parts: TextPart[]): string => parts.map(({ text }) => text).join('')
const matched = (parts: TextPart[]): string[] =>
  parts.filter(({ isMatch }) => isMatch).map(({ text }) => text)

interface Scene extends LibraryHarness {
  lanterns: string
  tides: string
  search: SearchService
  find(text: string, filters?: SearchFilters): SearchResults
  found(text: string, filters?: SearchFilters): string[]
  counts(facet: FacetId, filters?: SearchFilters): Record<string, number>
}

async function scene(folder?: string): Promise<Scene> {
  const library = createLibrary(folder)
  const { paperId: lanterns } = await library.importFixture('lanterns-v1.pdf')
  const { paperId: tides } = await library.importFixture('tides.pdf')
  const search = new SearchService(library.db)
  const find: Scene['find'] = (text, filters = {}) => search.search({ text, filters })
  return {
    ...library,
    lanterns,
    tides,
    search,
    find,
    found: (text, filters) => find(text, filters).groups.map(({ paperId }) => paperId),
    counts(facet, filters) {
      const { values } = find('', filters).facets.find(({ id }) => id === facet) as Facet
      return Object.fromEntries(values.map(({ label, count }) => [label, count]))
    }
  }
}

describe('text search', () => {
  it('finds page text and says exactly where it is', async () => {
    const { db, find, tides } = await scene()
    const { groups } = find('borrowed clocks')
    const hit = groups
      .find(({ paperId }) => paperId === tides)!
      .hits.find((h) => h.type === 'page')!
    const { page, start, end } = hit.passage
    const text = db
      .prepare('SELECT text FROM page_texts WHERE file_id = ? AND page = ?')
      .pluck()
      .get(hit.fileId, page) as string
    expect(text.slice(start, end)).toMatch(/^borrowed\sclocks$/i)
    expect(matched(hit.excerpt).join(' ')).toMatch(/borrowed clocks/i)
  })

  it('finds highlights by quote and by reason, and follows edits, deletes and undo', async () => {
    const { run, bus, highlight, find, lanterns } = await scene()
    const { id } = await highlight(lanterns, 'forty readers')
    run('highlight.update', { id, patch: { reason: 'Contradicts Zimmermann' } })
    const hits = (text: string): string[] =>
      find(text).groups.flatMap((group) =>
        group.hits.flatMap((h) => (h.type === 'highlight' ? h.id : []))
      )
    expect(hits('zimmermann')).toEqual([id])
    expect(hits('forty readers')).toEqual([id])
    run('highlight.remove', { ids: [id] })
    expect(hits('zimmermann')).toEqual([])
    bus.undo()
    expect(hits('zimmermann')).toEqual([id])
  })

  it('finds a paper by one word of the title and one of the authors, before other papers', async () => {
    const { run, found, find, tides } = await scene()
    run('metadata.edit', {
      paperId: tides,
      values: { title: 'Counting Things' },
      authors: [author('Iris Castellan'), author('Omar Vidal')]
    })
    expect(found('vidal counting')[0]).toBe(tides)
    const [group] = find('vidal counting').groups
    expect(matched(group.title)).toEqual(['Counting'])
    expect(group.authors.map(plain)).toEqual(['Iris Castellan', 'Omar Vidal'])
    expect(matched(group.authors[1])).toEqual(['Vidal'])
  })

  it('forgives typos and says so, but not when the word exists', async () => {
    const { find, found, tides } = await scene()
    const { corrections } = find('borowed')
    expect(corrections).toEqual([{ typed: 'borowed', used: ['borrowed'] }])
    expect(found('borowed')).toContain(tides)
    expect(find('borrowed').corrections).toEqual([])
    expect(find('borro').corrections).toEqual([])
    expect(found('xylophonist')).toEqual([])
  })

  it.each([
    '"',
    '""',
    '*',
    'a AND',
    'NOT (',
    'title:x',
    '^',
    '-',
    "'; DROP",
    '"unfinished ph',
    '{}'
  ])('takes %j as plain text', async (text) => {
    const { find } = await scene()
    expect(() => find(text)).not.toThrow()
  })

  it('leaves out deleted papers', async () => {
    const { run, found, tides } = await scene()
    run('paper.remove', { ids: [tides] })
    expect(found('borrowed clocks')).not.toContain(tides)
    expect(found('')).not.toContain(tides)
  })
})

const author = (name: string): AuthorEntry => ({
  personId: null,
  name,
  affiliation: null,
  isEqualContribution: false,
  isCorresponding: false
})

describe('filters', () => {
  let s: Scene
  let projectId: string
  const tagId = (name: string): string =>
    s.db.prepare('SELECT id FROM tags WHERE name = ?').pluck().get(name) as string

  beforeAll(async () => {
    const folder = mkdtempSync(join(tmpdir(), 'whylight-test-'))
    s = await scene(folder)
    const { run, highlight, lanterns, tides } = s
    await highlight(lanterns, 'forty readers', 'kind-question')
    const claim = await highlight(lanterns, 'Readers mark', 'kind-key-claim')
    run('metadata.edit', { paperId: lanterns, values: { year: 2020 } })
    run('metadata.edit', { paperId: tides, values: { year: 2021 } })
    projectId = run('project.create', { name: 'Thesis' }).id
    run('project.setPapers', { projectId, paperIds: [lanterns, tides], isMember: true })
    run('tag.set', { name: 'method/graphs', target: 'highlight', ids: [claim.id], isTagged: true })
    run('tag.set', { name: 'method', target: 'paper', ids: [tides], isTagged: true })
    return () => rmSync(folder, { recursive: true, force: true })
  }, 30_000)

  it('combine, and either year will do', () => {
    const { found, lanterns, tides } = s
    expect(found('', { project: [projectId], year: ['2020'] })).toEqual([lanterns])
    expect(found('', { year: ['2020', '2021'] }).toSorted()).toEqual([lanterns, tides].toSorted())
    expect(found('', { kind: ['kind-question'], year: ['2021'] })).toEqual([])
  })

  it('show only the highlights that fit', () => {
    const { groups, highlightCount } = s.find('', { kind: ['kind-question'] })
    expect(highlightCount).toBe(1)
    expect(groups.flatMap(({ hits }) => hits)).toMatchObject([{ kindId: 'kind-question' }])
  })

  it('count the papers each choice would show', () => {
    expect(s.counts('kind')).toEqual({ 'Key claim': 1, Question: 1 })
    expect(s.counts('project')).toEqual({ Thesis: 2 })
    // The other year stays on offer, because choosing it adds papers.
    expect(s.counts('year', { year: ['2020'] })).toEqual({ '2021': 1, '2020': 1 })
    expect(s.counts('project', { year: ['2020'] })).toEqual({ Thesis: 1 })
    expect(s.counts('kind', { year: ['2021'] })).toEqual({})
  })

  it('count nested tags for the tag above, on papers and highlights alike', () => {
    expect(s.counts('tag')).toEqual({ method: 2, 'method/graphs': 1 })
    expect(s.found('', { tag: [tagId('method/graphs')] })).toEqual([s.lanterns])
    expect(s.find('', { tag: [tagId('method/graphs')] }).highlightCount).toBe(1)
  })

  it('keep a chosen value that is gone, so it can be taken off', () => {
    expect(s.counts('tag', { tag: ['gone'] })).toEqual({ 'No longer exists': 0 })
  })

  it('work together with text', () => {
    const { groups } = s.find('readers', { kind: ['kind-question'] })
    expect(groups).toHaveLength(1)
    expect(groups[0].hits.map(({ type }) => type)).toEqual(['highlight'])
  })

  it('pick a random highlight among the results only', () => {
    const pick = (filters: SearchFilters): unknown => s.search.random({ text: '', filters })
    expect(pick({ kind: ['kind-question'] })).toMatchObject({ paperId: s.lanterns })
    expect(pick({ year: ['2021'] })).toBeNull()
  })
})

describe('collections', () => {
  it('include the papers of the collections inside', async () => {
    const { run, found, tides } = await scene()
    const outer = run('collection.create', { name: 'Outer', parentId: null }).id
    const inner = run('collection.create', { name: 'Inner', parentId: outer }).id
    run('collection.setPapers', { collectionId: inner, paperIds: [tides], isMember: true })
    expect(found('', { collection: [outer] })).toEqual([tides])
  })
})

describe('parseTerms', () => {
  it('keeps phrases whole and lets only the last word be half typed', () => {
    expect(parseTerms('graph "neural nets" atten')).toEqual([
      { text: 'graph', isPhrase: false, isPrefix: false },
      { text: 'neural nets', isPhrase: true, isPrefix: false },
      { text: 'atten', isPhrase: false, isPrefix: true }
    ])
  })
})

describe('editDistance', () => {
  it.each([
    ['borowed', 'borrowed', 1],
    ['atention', 'attention', 1],
    ['netowrk', 'network', 1],
    ['same', 'same', 0],
    ['short', 'something', 3],
    ['cat', 'dog', 3]
  ])('%s → %s is %i (3 means more than 2)', (a, b, distance) => {
    expect(editDistance(a, b, 2)).toBe(distance)
  })
})

describe('bestPassage', () => {
  const mark = (text: string): string => text.replace(/\[(.*?)\]/g, `${MATCH_START}$1${MATCH_END}`)

  it('prefers the place where different words meet', () => {
    const marked = readMarks(mark(`[graph] ${'x '.repeat(200)}[graph] of [nets]`))
    const { start, end } = bestPassage(marked)!
    expect(marked.text.slice(start, end)).toBe('graph of nets')
  })
})
