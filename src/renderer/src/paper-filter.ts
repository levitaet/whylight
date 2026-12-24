import type { PaperSummary } from '../../shared/views'

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Every word must appear somewhere in the title, authors, venue or year. Accents don't matter. */
export function matchesFilter(paper: PaperSummary, filter: string): boolean {
  const text = fold(
    [paper.title, ...paper.authors, paper.venue ?? '', String(paper.year ?? '')].join(' ')
  )
  return fold(filter)
    .split(/\s+/)
    .every((word) => text.includes(word))
}
