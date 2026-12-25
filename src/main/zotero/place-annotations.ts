import type { HighlightPlacement } from '../../shared/commands'
import type { HighlightType, PageAnchor, PdfRect } from '../../shared/entities'
import { placementOf } from '../../shared/placement'
import { QuoteLocator, type TextRange } from '../library/locate-quote'
import type { PdfReader } from '../pdf/pdf-reader'
import type { ZoteroAnnotation } from './zotero-library'

export interface PlacedAnnotation {
  annotation: ZoteroAnnotation
  type: HighlightType
  placement: HighlightPlacement
}

/** Further apart than this, in points, it is the same words in another place. */
const SAME_SPOT = 30

/**
 * Finds the words of Zotero's highlights in the text of a PDF. Where the words can't be found, the
 * highlight becomes an area at the place Zotero saved.
 */
export async function placeAnnotations(
  reader: PdfReader,
  path: string,
  pages: readonly string[],
  annotations: readonly ZoteroAnnotation[]
): Promise<PlacedAnnotation[]> {
  const locator = new QuoteLocator(pages)
  const candidates = annotations.map((annotation) => candidatesFor(annotation, locator))
  // The PDF is opened once for all of them.
  const spans = candidates.flat(2)
  const measured = spans.length > 0 ? await reader.measure(path, spans) : []
  const next = measured.values()
  const measuredCandidates = candidates.map((options) =>
    options.map((ranges) => ranges.map(() => next.next().value!))
  )

  return annotations.flatMap((annotation, index): PlacedAnnotation[] => {
    const anchors = closest(annotation.rects, measuredCandidates[index])
    if (anchors) {
      const placement = placementOf(anchors, (page) => pages[page - 1])
      return [{ annotation, type: 'text', placement }]
    }
    if (annotation.rects.length === 0 || annotation.page > pages.length) return []
    return [{ annotation, type: 'area', placement: areaOf(annotation, pages) }]
  })
}

function candidatesFor(
  { type, text, page }: ZoteroAnnotation,
  locator: QuoteLocator
): TextRange[][] {
  if (type !== 'highlight') return []
  const exact = locator.occurrences(text, page)
  if (exact.length > 0) return exact
  const similar = locator.locate({ quoteExact: text, quotePrefix: '', quoteSuffix: '' }, page)
  return similar ? [similar.ranges] : []
}

function closest(
  rects: readonly PdfRect[],
  candidates: readonly PageAnchor[][]
): PageAnchor[] | null {
  const distance = ([first]: PageAnchor[]): number => {
    if (rects.length === 0) return 0
    const [found] = first.rects
    return found
      ? Math.abs(found[0] - rects[0][0]) + Math.abs(centerY(found) - centerY(rects[0]))
      : Infinity
  }
  const [best] = candidates.toSorted((a, b) => distance(a) - distance(b))
  return best && distance(best) <= SAME_SPOT ? best : null
}

const centerY = ([, bottom, , top]: PdfRect): number => (bottom + top) / 2

function areaOf(
  { page, rects, offset }: ZoteroAnnotation,
  pages: readonly string[]
): HighlightPlacement {
  const start = Math.min(offset, pages[page - 1].length)
  const side = (index: number, pick: (...values: number[]) => number): number =>
    pick(...rects.map((rect) => rect[index]))
  const box: PdfRect = [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)]
  return {
    anchors: [{ page, start, end: start, rects: [box] }],
    quoteExact: '',
    quotePrefix: '',
    quoteSuffix: ''
  }
}
