import type { Highlight } from '../../shared/entities'

export interface TextRange {
  page: number
  start: number
  end: number
}

type Quote = Pick<Highlight, 'quoteExact' | 'quotePrefix' | 'quoteSuffix'>

export interface LocatedQuote {
  ranges: TextRange[]
  /** False when some characters differ from the saved quote. */
  isExact: boolean
}

/** A document reduced to the characters that survive a new layout, with their original places. */
interface Skeleton {
  text: string
  /** Page number and offset of each character in `text`. */
  page: number[]
  offset: number[]
}

const IGNORED = /[\s\u00ad\u2010-\u2015\u2212-]/
const SEED_LENGTH = 8
const MAX_DIFFERENCE = 0.25
const SHORT_QUOTE = 12
const MIN_CONTEXT = 4

/** Drops spaces and hyphens and unfolds ligatures, so line breaks don't matter. */
function appendSkeleton(skeleton: Skeleton, text: string, page: number): void {
  for (let offset = 0; offset < text.length; offset++) {
    for (const char of text[offset].normalize('NFKC').toLowerCase()) {
      if (IGNORED.test(char)) continue
      skeleton.text += char
      for (let unit = 0; unit < char.length; unit++) {
        skeleton.page.push(page)
        skeleton.offset.push(offset)
      }
    }
  }
}

function skeletonOf(pages: readonly string[]): Skeleton {
  const skeleton: Skeleton = { text: '', page: [], offset: [] }
  pages.forEach((text, index) => appendSkeleton(skeleton, text, index + 1))
  return skeleton
}

/** Finds saved quotes in a document's pages. Build one per document: preparing the text is slow. */
export class QuoteLocator {
  private readonly document: Skeleton

  constructor(pages: readonly string[]) {
    this.document = skeletonOf(pages)
  }

  /** `near` breaks ties between equal matches: the page the highlight was on before. */
  locate(quote: Quote, near: number): LocatedQuote | null {
    const pattern = skeletonOf([quote.quoteExact]).text
    if (pattern === '') return null
    const prefix = skeletonOf([quote.quotePrefix]).text
    const suffix = skeletonOf([quote.quoteSuffix]).text
    const start = this.findExact(pattern, prefix, suffix, near)
    if (start !== null) {
      return { ranges: this.rangesOf(start, start + pattern.length), isExact: true }
    }
    const similar = this.findSimilar(pattern)
    return similar && { ranges: this.rangesOf(similar.start, similar.end), isExact: false }
  }

  /** Everywhere the same words start on a page. */
  occurrences(quote: string, onPage: number): TextRange[][] {
    const pattern = skeletonOf([quote]).text
    const { text, page } = this.document
    const found: TextRange[][] = []
    if (pattern === '') return found
    for (let at = text.indexOf(pattern, page.indexOf(onPage)); page[at] === onPage;) {
      found.push(this.rangesOf(at, at + pattern.length))
      at = text.indexOf(pattern, at + 1)
    }
    return found
  }

  private findExact(pattern: string, prefix: string, suffix: string, near: number): number | null {
    const { text, page } = this.document
    const matches: { start: number; context: number; distance: number }[] = []
    for (let start = text.indexOf(pattern); start >= 0; start = text.indexOf(pattern, start + 1)) {
      const before = commonSuffix(text.slice(Math.max(0, start - prefix.length), start), prefix)
      const after = commonPrefix(text.slice(start + pattern.length), suffix)
      matches.push({ start, context: before + after, distance: Math.abs(page[start] - near) })
    }
    if (matches.length === 0) return null
    matches.sort((a, b) => b.context - a.context || a.distance - b.distance)
    const [best] = matches
    // "the" appears everywhere: a short quote only counts where its surroundings match too.
    if (
      pattern.length < SHORT_QUOTE &&
      best.context < Math.min(MIN_CONTEXT, prefix.length + suffix.length)
    ) {
      return null
    }
    return best.start
  }

  private findSimilar(pattern: string): { start: number; end: number } | null {
    if (pattern.length < SHORT_QUOTE) return null
    const limit = Math.floor(pattern.length * MAX_DIFFERENCE)
    let best: ApproximateMatch | null = null
    for (const from of this.candidateStarts(pattern, limit)) {
      const window = this.document.text.slice(from, from + pattern.length + 2 * limit)
      const match = approximateMatch(pattern, window)
      if (match.distance > limit || (best && match.distance >= best.distance)) continue
      best = { ...match, start: from + match.start, end: from + match.end }
    }
    return best
  }

  /** Places worth a closer look: wherever a short piece of the quote appears unchanged. */
  private candidateStarts(pattern: string, slack: number): Set<number> {
    const { text } = this.document
    const starts = new Set<number>()
    for (let at = 0; at + SEED_LENGTH <= pattern.length; at += SEED_LENGTH) {
      const seed = pattern.slice(at, at + SEED_LENGTH)
      for (let hit = text.indexOf(seed); hit >= 0; hit = text.indexOf(seed, hit + 1)) {
        // Rounded, so neighbouring seeds share one window.
        const start = Math.max(0, hit - at - slack)
        starts.add(start - (start % Math.max(1, slack)))
      }
    }
    return starts
  }

  private rangesOf(start: number, end: number): TextRange[] {
    const { page, offset } = this.document
    const ranges: TextRange[] = []
    for (let at = start; at < end; at++) {
      const last = ranges.at(-1)
      if (last?.page === page[at]) last.end = offset[at] + 1
      else ranges.push({ page: page[at], start: offset[at], end: offset[at] + 1 })
    }
    return ranges
  }
}

function commonPrefix(a: string, b: string): number {
  let length = 0
  while (length < a.length && length < b.length && a[length] === b[length]) length++
  return length
}

function commonSuffix(a: string, b: string): number {
  let length = 0
  while (length < a.length && length < b.length && a.at(-1 - length) === b.at(-1 - length)) length++
  return length
}

interface ApproximateMatch {
  start: number
  end: number
  distance: number
}

/** The stretch of `text` with the smallest edit distance to `pattern` (Sellers' algorithm). */
function approximateMatch(pattern: string, text: string): ApproximateMatch {
  // Column i: the best match of pattern[0, i) ending at the current character, and where it began.
  let cost = Array.from({ length: pattern.length + 1 }, (_, i) => i)
  let begin = new Array<number>(pattern.length + 1).fill(0)
  let best: ApproximateMatch = { start: 0, end: 0, distance: pattern.length }
  for (let end = 1; end <= text.length; end++) {
    const nextCost = [0]
    const nextBegin = [end]
    for (let i = 1; i <= pattern.length; i++) {
      const replace = cost[i - 1] + (pattern[i - 1] === text[end - 1] ? 0 : 1)
      const skipText = cost[i] + 1
      const skipPattern = nextCost[i - 1] + 1
      nextCost[i] = Math.min(replace, skipText, skipPattern)
      nextBegin[i] =
        nextCost[i] === replace
          ? begin[i - 1]
          : nextCost[i] === skipText
            ? begin[i]
            : nextBegin[i - 1]
    }
    cost = nextCost
    begin = nextBegin
    const distance = cost[pattern.length]
    if (distance < best.distance) best = { start: begin[pattern.length], end, distance }
  }
  return best
}
