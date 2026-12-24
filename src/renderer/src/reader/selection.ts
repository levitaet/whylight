import type { HighlightPlacement } from '../../../shared/commands'
import type { PageAnchor, PdfRect } from '../../../shared/entities'
import { buildPageText, roundRect, type PageText } from '../../../shared/page-text'
import type { RenderedPage } from './document-viewer'
import { mergeLines, type Box } from './line-boxes'

const CONTEXT_LENGTH = 32

type PageModel = RenderedPage & PageText

/** Turns the browser's selection into the anchors and quote of a highlight. */
export function placementOfSelection(
  selection: Selection,
  rendered: readonly RenderedPage[]
): HighlightPlacement | null {
  if (selection.rangeCount === 0 || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const pages = rendered
    .filter(({ element }) => range.intersectsNode(element))
    .map((page) => ({ ...page, ...buildPageText(page.items) }))

  const parts = pages.flatMap((page) => {
    const anchor = anchorOnPage(range, page)
    return anchor ? [{ page, anchor }] : []
  })
  const first = parts.at(0)
  const last = parts.at(-1)
  if (!first || !last) return null
  return {
    anchors: parts.map(({ anchor }) => anchor),
    quoteExact: parts
      .map(({ page, anchor }) => page.text.slice(anchor.start, anchor.end))
      .join('\n'),
    quotePrefix: first.page.text.slice(
      Math.max(0, first.anchor.start - CONTEXT_LENGTH),
      first.anchor.start
    ),
    quoteSuffix: last.page.text.slice(last.anchor.end, last.anchor.end + CONTEXT_LENGTH)
  }
}

/** An area has no text of its own. Its offset only gives it a place in reading order. */
export function placementOfArea(page: RenderedPage, area: Box): HighlightPlacement {
  const { itemStart, text } = buildPageText(page.items)
  const rect = toPdfRect(page, area)
  const below = page.items.findIndex(
    ({ transform, str }) =>
      str.trim() !== '' && transform[5] < rect[3] && transform[4] >= rect[0] - transform[0]
  )
  const start = below < 0 ? text.length : itemStart[below]
  return {
    anchors: [{ page: page.number, start, end: start, rects: [rect] }],
    quoteExact: '',
    quotePrefix: '',
    quoteSuffix: ''
  }
}

/**
 * Walks the selected part of each text item. Measuring the items one by one avoids the stray boxes
 * `range.getClientRects()` adds for whole elements inside the range.
 */
function anchorOnPage(range: Range, page: PageModel): PageAnchor | null {
  const boxes: Box[] = []
  let start = Infinity
  let end = -Infinity
  page.textDivs.forEach((div, index) => {
    if (!div.isConnected || !range.intersectsNode(div)) return
    const part = selectedPart(range, div)
    if (!part) return
    start = Math.min(start, page.itemStart[index] + part.from)
    end = Math.max(end, page.itemStart[index] + part.to)
    boxes.push(...part.boxes)
  })
  if (boxes.length === 0) return null
  const rects = mergeLines(boxes).map((box) => toPdfRect(page, box))
  return { page: page.number, start, end, rects }
}

function selectedPart(
  range: Range,
  div: HTMLElement
): { from: number; to: number; boxes: Box[] } | null {
  const part = document.createRange()
  part.selectNodeContents(div)
  // Find marks split an item into several nodes, so offsets count text, not nodes.
  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) {
    part.setStart(range.startContainer, range.startOffset)
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) {
    part.setEnd(range.endContainer, range.endOffset)
  }
  const length = part.toString().length
  if (length === 0) return null
  const before = document.createRange()
  before.selectNodeContents(div)
  before.setEnd(part.startContainer, part.startOffset)
  const from = before.toString().length
  const boxes = [...part.getClientRects()].filter(
    ({ width, height }) => width > 0.5 && height > 0.5
  )
  return { from, to: from + length, boxes }
}

function toPdfRect({ element, viewport }: RenderedPage, box: Box): PdfRect {
  const origin = element.getBoundingClientRect()
  const [x0, y0] = viewport.convertToPdfPoint(box.left - origin.left, box.bottom - origin.top)
  const [x1, y1] = viewport.convertToPdfPoint(box.right - origin.left, box.top - origin.top)
  return roundRect([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)])
}
