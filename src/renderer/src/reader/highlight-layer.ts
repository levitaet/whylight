import type { Highlight } from '../../../shared/entities'
import type { RenderedPage } from './document-viewer'

export interface HighlightStyle {
  color: string
  /** Highlights from an earlier read-through. */
  isFaded: boolean
  isSelected: boolean
}

const LAYER_CLASS = 'highlight-layer'

/** Draws highlights over a page. Positions are percentages, so zooming needs no redraw. */
export function drawHighlights(
  page: RenderedPage,
  highlights: readonly Highlight[],
  styleOf: (highlight: Highlight) => HighlightStyle
): void {
  const layer = document.createElement('div')
  layer.className = LAYER_CLASS
  for (const highlight of highlights) {
    if (highlight.anchorState === 'orphan') continue
    const { color, isFaded, isSelected } = styleOf(highlight)
    for (const rect of rectsOn(highlight, page.number)) {
      const [x0, y0] = page.viewport.convertToViewportPoint(rect[0], rect[1])
      const [x1, y1] = page.viewport.convertToViewportPoint(rect[2], rect[3])
      const { width, height } = page.viewport
      const mark = document.createElement('div')
      mark.className = `mark ${highlight.type}`
      mark.classList.toggle('faded', isFaded)
      mark.classList.toggle('selected', isSelected)
      mark.style.setProperty('--color', color)
      mark.style.left = percent(Math.min(x0, x1) / width)
      mark.style.top = percent(Math.min(y0, y1) / height)
      mark.style.width = percent(Math.abs(x1 - x0) / width)
      mark.style.height = percent(Math.abs(y1 - y0) / height)
      layer.append(mark)
    }
  }
  page.element.querySelector(`.${LAYER_CLASS}`)?.remove()
  page.element.append(layer)
}

/**
 * The highlight under the pointer. The smallest wins, so one inside a larger area can be clicked.
 * Marks don't catch clicks themselves, because that would block text selection.
 */
export function highlightAt(
  page: RenderedPage,
  highlights: readonly Highlight[],
  clientX: number,
  clientY: number
): Highlight | null {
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

const rectsOn = (highlight: Highlight, page: number): Highlight['anchors'][number]['rects'] =>
  highlight.anchors.filter((anchor) => anchor.page === page).flatMap(({ rects }) => rects)

const percent = (fraction: number): string => `${(fraction * 100).toFixed(3)}%`
