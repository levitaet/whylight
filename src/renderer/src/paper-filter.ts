import type { PaperSummary } from '../../shared/views'

/** Without accents or capitals, for comparing what people type. */
export const foldText = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Every word must appear somewhere in the title, authors, venue or year. Accents don't matter. */
export function matchesFilter(paper: PaperSummary, filter: string): boolean {
  const text = foldText(
    [paper.title, ...paper.authors, paper.venue ?? '', String(paper.year ?? '')].join(' ')
  )
  return foldText(filter)
    .split(/\s+/)
    .every((word) => text.includes(word))
}

/** A lookup ended without a certain answer, and the user hasn't decided what to do about it. */
export const needsMetadata = ({ metadataState }: PaperSummary): boolean =>
  metadataState === 'needs_review' ||
  metadataState === 'not_found' ||
  metadataState === 'unavailable'
