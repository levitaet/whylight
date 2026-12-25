import type { AuthorRecord } from '../../shared/metadata'

/** Titles this close are the same title, give or take punctuation and hyphens. */
export const SAME_TITLE = 0.95
/** Sources answer every search with something. Below this, it isn't worth showing. */
export const PLAUSIBLE_TITLE = 0.5
/** Below this, two records describe different papers. */
export const RELATED_TITLE = 0.6

const NUMBERED_PART = /^(\d+|[ivx]+)$/

const wordsOf = (text: string): string[] =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

/** 0 to 1. Compares letters, so "pre-training" equals "pretraining". */
export function titleScore(a: string, b: string): number {
  const [left, right] = [wordsOf(a), wordsOf(b)]
  const [x, y] = [left.join(''), right.join('')]
  if (x === '' || y === '') return 0
  if (x === y) return 1
  const score = overlap(trigrams(x), trigrams(y))
  // "Part I" and "Part II" are one letter apart but different papers.
  const sameParts = numberedParts(left) === numberedParts(right)
  return sameParts ? score : Math.min(score, SAME_TITLE - 0.05)
}

/** Whether a title is printed in a text, allowing for words the layout broke or dropped. */
export function isTitleIn(title: string, text: string): boolean {
  const titleWords = wordsOf(title)
  const textWords = wordsOf(text)
  if (titleWords.length === 0) return false
  if (textWords.join('').includes(titleWords.join(''))) return true
  const known = new Set(textWords)
  return titleWords.filter((word) => known.has(word)).length / titleWords.length >= 0.8
}

export function isAnyAuthorIn(authors: readonly AuthorRecord[], text: string): boolean {
  const known = new Set(wordsOf(text))
  return authors.some(({ name, familyName }) => {
    const words = wordsOf(familyName ?? name)
    return words.length > 0 && words.every((word) => known.has(word))
  })
}

const numberedParts = (words: string[]): string =>
  words.filter((word) => NUMBERED_PART.test(word)).join(' ')

function trigrams(text: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (let start = 0; start < Math.max(1, text.length - 2); start++) {
    const gram = text.slice(start, start + 3)
    counts.set(gram, (counts.get(gram) ?? 0) + 1)
  }
  return counts
}

/** Dice coefficient. */
function overlap(a: Map<string, number>, b: Map<string, number>): number {
  const size = (counts: Map<string, number>): number => [...counts.values()].reduce((x, y) => x + y)
  let shared = 0
  for (const [gram, count] of a) shared += Math.min(count, b.get(gram) ?? 0)
  return (2 * shared) / (size(a) + size(b))
}
