import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import { SearchService } from '../../src/main/search/search-service'
import { createTestLibrary } from '../helpers/database'

const PAPERS = 500
const PAGES = 14
const WORDS_PER_PAGE = 500
const HIGHLIGHTS = 20
const VOCABULARY = 40_000

let search: SearchService

/** Always the same numbers, so a slow run can be repeated. */
function createRandom(seed = 7): () => number {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

beforeAll(() => {
  const { db } = createTestLibrary()
  const random = createRandom()
  const syllables = ['ba', 'con', 'der', 'fi', 'gra', 'lo', 'men', 'net', 'pro', 'sta', 'ti', 'ver']
  const syllable = (): string => syllables[Math.floor(random() * syllables.length)]
  const words = Array.from({ length: VOCABULARY }, (_, index) =>
    index < 3
      ? ['the', 'model', 'attention'][index]
      : syllable() + syllable() + syllable() + syllable()
  )
  // A few words are everywhere and most are rare, as in real text.
  const word = (): string => words[Math.floor(VOCABULARY * random() ** 6)]
  const sentence = (length: number): string => Array.from({ length }, word).join(' ')
  const insert = (table: string, values: Record<string, unknown>): string => {
    const id = randomUUID()
    const row = { id, created_at: '2026-01-01', updated_at: '2026-01-01', ...values }
    const columns = Object.keys(row)
    db.prepare(
      `INSERT INTO ${table} (${columns.join()}) VALUES (${columns.map(() => '?').join()})`
    ).run(Object.values(row))
    return id
  }
  const addPage = db.prepare('INSERT INTO page_texts (file_id, page, text) VALUES (?, ?, ?)')

  db.transaction(() => {
    for (let paper = 0; paper < PAPERS; paper++) {
      const paperId = insert('papers', {
        title: sentence(8),
        abstract: sentence(150),
        year: 2000 + (paper % 25)
      })
      const fileId = insert('files', {
        paper_id: paperId,
        kind: 'paper',
        file_name: `${paper}.pdf`,
        original_name: `${paper}.pdf`,
        sha256: String(paper),
        size_bytes: 1,
        page_count: PAGES,
        has_text: 1
      })
      const readThroughId = insert('read_throughs', { paper_id: paperId, number: 1 })
      for (let page = 1; page <= PAGES; page++) addPage.run(fileId, page, sentence(WORDS_PER_PAGE))
      for (let n = 0; n < HIGHLIGHTS; n++) {
        insert('highlights', {
          paper_id: paperId,
          file_id: fileId,
          read_through_id: readThroughId,
          kind_id: n % 2 ? 'kind-idea' : 'kind-question',
          type: 'text',
          anchors: '[]',
          page: 1,
          sort_offset: n,
          quote_exact: sentence(20),
          quote_prefix: '',
          quote_suffix: '',
          reason: sentence(15)
        })
      }
    }
  })()
  search = new SearchService(db)
}, 60_000)

// US-22: results in under 300 ms on 500 papers.
it.each([
  ['a word on nearly every page', 'the'],
  ['several words', 'the model attention'],
  ['a typo', 'atention'],
  ['a half-typed word', 'con'],
  ['no text, only browsing', '']
])('is fast for %s', (name, text) => {
  const times = [1, 2, 3].map(() => {
    const start = performance.now()
    search.search({ text, filters: { kind: ['kind-question'] } })
    search.search({ text, filters: {} })
    return (performance.now() - start) / 2
  })
  const typical = times.toSorted((a, b) => a - b)[1]
  console.info(`search, ${name}: ${Math.round(typical)} ms`)
  expect(typical).toBeLessThan(300)
})
