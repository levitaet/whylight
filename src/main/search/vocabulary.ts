import type { Database } from 'better-sqlite3'
import { editDistance } from './edit-distance'
import type { SpellingHelp } from './text-query'

const MAX_SUGGESTIONS = 4
const LAST_CHARACTER = '\u{10ffff}'

interface VocabularyTerm {
  term: string
  doc: number
}

/** The words in the library, read from the search indexes themselves. */
export class Vocabulary implements SpellingHelp {
  constructor(private readonly db: Database) {}

  similarTo(word: string, isPrefix: boolean): string[] {
    const typed = normalize(word)
    // Compound words, numbers and short words have too many unrelated neighbours.
    if (!/^\p{L}{4,}$/u.test(typed) || this.contains(typed, isPrefix)) return []
    const limit = typed.length >= 8 ? 2 : 1
    const similar = this.startingWith(typed[0])
      .map(({ term, doc }) => ({ term, doc, distance: editDistance(typed, term, limit) }))
      .filter(({ distance }) => distance <= limit)
      .toSorted((a, b) => a.distance - b.distance || b.doc - a.doc)
    const closest = similar.filter(({ distance }) => distance === similar[0].distance)
    return [...new Set(closest.map(({ term }) => term))].slice(0, MAX_SUGGESTIONS)
  }

  private contains(word: string, isPrefix: boolean): boolean {
    const end = isPrefix ? word + LAST_CHARACTER : word
    return ['page_terms', 'doc_terms'].some(
      (table) =>
        this.db
          .prepare(`SELECT 1 FROM ${table} WHERE term >= ? AND term <= ? LIMIT 1`)
          .get(word, end) !== undefined
    )
  }

  /** Typos rarely hit the first letter, and reading only one letter keeps this fast. */
  private startingWith(letter: string): VocabularyTerm[] {
    const range = 'WHERE term >= @letter AND term <= @end'
    return this.db
      .prepare(
        `SELECT term, doc FROM page_terms ${range} UNION ALL SELECT term, doc FROM doc_terms ${range}`
      )
      .all({ letter, end: letter + LAST_CHARACTER }) as VocabularyTerm[]
  }
}

/** The same folding as the index: `remove_diacritics 2`. */
const normalize = (word: string): string =>
  word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
