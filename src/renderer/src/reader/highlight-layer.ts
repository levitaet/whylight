import type { Highlight, PdfRect } from '../../../shared/entities'
import type { RenderedPage } from './document-viewer'

/** What it takes to draw something on a page: a highlight, or a piece of handwriting. */
export type Mark = Pick<Highlight, 'id' | 'type' | 'anchorState' | 'anchors'>

export interface HighlightStyle {
  color: string
  /** Highlights from an earlier read-through. */
  isFaded: boolean
  isSelected: boolean
}

const HIGHLIGHT_LAYER = 'highlight-layer'
const PASSAGE_LAYER = 'passage-layer'

/** Draws highlights over a page. Positions are percentages, so zooming needs no redraw. */
export function drawHighlights<M extends Mark>(
  page: RenderedPage,
  highlights: readonly M[],
  styleOf: (highlight: M) => HighlightStyle
): void {
  const marks = highlights.flatMap((highlight) => {
    if (highlight.anchorState === 'orphan') return []
    const { color, isFaded, isSelected } = styleOf(highlight)
    return rectsOn(highlight, page.number).map((rect) => {
      const mark = createMark(page, rect)
      mark.classList.add(highlight.type)
      mark.classList.toggle('faded', isFaded)
      mark.classList.toggle('selected', isSelected)
      mark.style.setProperty('--color', color)
      return mark
    })
  })
  replaceLayer(page, HIGHLIGHT_LAYER, marks)
}

/** Underlines text the reader was opened for. It is not a highlight and is never saved. */
export function drawPassage(page: RenderedPage, rects: readonly PdfRect[]): void {
  const marks = rects.map((rect) => {
    const mark = createMark(page, rect)
    mark.classList.add('passage')
    return mark
  })
  replaceLayer(page, PASSAGE_LAYER, marks)
}

function createMark({ viewport }: RenderedPage, rect: PdfRect): HTMLElement {
  const [x0, y0] = viewport.convertToViewportPoint(rect[0], rect[1])
  const [x1, y1] = viewport.convertToViewportPoint(rect[2], rect[3])
  const mark = document.createElement('div')
  mark.className = 'mark'
  mark.style.left = percent(Math.min(x0, x1) / viewport.width)
  mark.style.top = percent(Math.min(y0, y1) / viewport.height)
  mark.style.width = percent(Math.abs(x1 - x0) / viewport.width)
  mark.style.height = percent(Math.abs(y1 - y0) / viewport.height)
  return mark
}

function replaceLayer({ element }: RenderedPage, name: string, marks: HTMLElement[]): void {
  const layer = document.createElement('div')
  layer.className = `mark-layer ${name}`
  layer.append(...marks)
  element.querySelector(`.${name}`)?.remove()
  element.append(layer)
}

/**
 * The highlight under the pointer. The smallest wins, so one inside a larger area can be clicked.
 * Marks don't catch clicks themselves, because that would block text selection.
 */
export function highlightAt<M extends Mark>(
  page: RenderedPage,
  highlights: readonly M[],
  clientX: number,
  clientY: number
): M | null {
  const origin = page.element.getBoundingClientRect()
  const [x, y] = page.viewport.convertToPdfPoint(clientX - origin.left, clientY - origin.top)
  const hits = highlights.flatMap((highlight) => {
    if (highlight.anchorState === 'orphan') return []
    const rects = rectsOn(highlight, page.number)
    const isHit = rects.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)
    const size = rects.reduce((sum, [x0, y0, x1, y1]) => sum + (x1 - x0) * (y1 - y0), 0)
    return isHit ? [{ highlight, size }] : []
  })
  hits.sort((a, b) => a.size - b.size)
  return hits[0]?.highlight ?? null
}

const rectsOn = (highlight: Mark, page: number): PdfRect[] =>
  highlight.anchors.filter((anchor) => anchor.page === page).flatMap(({ rects }) => rects)

const percent = (fraction: number): string => `${(fraction * 100).toFixed(3)}%`
