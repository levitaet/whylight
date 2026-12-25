import type { HighlightPlacement } from './commands'
import type { PageAnchor } from './entities'

/** How much text around a quote is saved with it, to tell equal quotes apart. */
const CONTEXT_LENGTH = 32

/** The quote that belongs to some anchors. `textOf` gives the whole text of a page. */
export function placementOf(
  anchors: PageAnchor[],
  textOf: (page: number) => string
): HighlightPlacement {
  const first = anchors[0]
  const last = anchors[anchors.length - 1]
  return {
    anchors,
    quoteExact: anchors.map(({ page, start, end }) => textOf(page).slice(start, end)).join('\n'),
    quotePrefix: textOf(first.page).slice(Math.max(0, first.start - CONTEXT_LENGTH), first.start),
    quoteSuffix: textOf(last.page).slice(last.end, last.end + CONTEXT_LENGTH)
  }
}
