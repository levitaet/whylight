import type { PageTextItem } from '../../shared/page-text'

const MIN_LENGTH = 8
const MAX_LENGTH = 300
const SIZE_TOLERANCE = 0.5

/** Papers print their title in the largest type in the upper part of page 1. */
export function guessTitle(items: readonly PageTextItem[], pageHeight: number): string | null {
  const candidates = items.filter(
    ({ str, transform }) =>
      // Skips rotated text, such as the arXiv stamp in the margin.
      str.trim() !== '' && transform[1] === 0 && transform[5] > pageHeight * 0.4
  )
  const sizes = [...new Set(candidates.map(fontSize))].sort((a, b) => b - a)
  for (const size of sizes) {
    const text = joinLines(candidates.filter((item) => size - fontSize(item) < SIZE_TOLERANCE))
    // A lone drop cap or journal logo is large too, but short.
    if (text.length >= MIN_LENGTH && text.length <= MAX_LENGTH) return text
  }
  return null
}

const fontSize = ({ transform }: PageTextItem): number => Math.abs(transform[3])

function joinLines(items: readonly PageTextItem[]): string {
  return items
    .map(({ str }) => str.trim())
    .join(' ')
    .replace(/(\w)- (?=[a-z])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}
