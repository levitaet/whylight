// SPIKE-02: map a DOM selection over pdf.js text layers to the three highlight selectors.
// Throwaway prototype code; the real reader will be rebuilt in src/renderer/src/reader/.

import type { PageViewport } from 'pdfjs-dist'

export interface PageModel {
  pageNumber: number
  /** Root element of the page (canvas + text layer). */
  el: HTMLElement
  textLayerEl: HTMLElement
  viewport: PageViewport
  /** One span per text item, same order as `items`. */
  textDivs: HTMLElement[]
  items: { str: string; hasEOL: boolean }[]
  /** Character offset of each item in `text`. */
  itemStart: number[]
  /** Page text: items joined, with '\n' after items that end a line. */
  text: string
}

export interface PageSelector {
  page: number
  /** TextPositionSelector: character offsets into the page text. */
  start: number
  end: number
  /** TextQuoteSelector. */
  exact: string
  prefix: string
  suffix: string
  /** Geometry selector: rects in PDF user space [x0, y0, x1, y1] (origin bottom-left). */
  rects: [number, number, number, number][]
}

export function buildPageText(items: { str: string; hasEOL: boolean }[]): {
  text: string
  itemStart: number[]
} {
  const itemStart: number[] = []
  let text = ''
  for (const item of items) {
    itemStart.push(text.length)
    text += item.str + (item.hasEOL ? '\n' : '')
  }
  return { text, itemStart }
}

/** Index of the text item whose span contains `node`, or -1. */
function itemIndexOf(page: PageModel, node: Node): number {
  const el = node instanceof HTMLElement ? node : node.parentElement
  const span = el?.closest('span')
  return span ? page.textDivs.indexOf(span) : -1
}

/** Convert a DOM boundary point (node, offset) to a character offset in the page text. */
export function charOffset(page: PageModel, node: Node, offset: number, isEnd: boolean): number {
  // Inside a text node of a span: exact position.
  if (node.nodeType === Node.TEXT_NODE) {
    const i = itemIndexOf(page, node)
    if (i >= 0) return page.itemStart[i] + Math.min(offset, page.items[i].str.length)
  }
  // On the span element itself: offset counts child nodes (0 = before text, 1 = after).
  const iSpan = itemIndexOf(page, node)
  if (iSpan >= 0 && node instanceof HTMLElement && node.tagName === 'SPAN') {
    return page.itemStart[iSpan] + (offset > 0 ? page.items[iSpan].str.length : 0)
  }
  // Between children of the text layer (or deeper container): find the nearest span.
  const children = Array.from(node.childNodes)
  const scan = isEnd ? children.slice(0, offset).reverse() : children.slice(offset)
  for (const child of scan) {
    const i = child instanceof HTMLElement ? page.textDivs.indexOf(child) : -1
    if (i >= 0) return page.itemStart[i] + (isEnd ? page.items[i].str.length : 0)
  }
  return isEnd ? page.text.length : 0
}

const QUOTE_CONTEXT = 32

/** Turn the current selection into one selector per page it touches. */
export function selectionToSelectors(sel: Selection, pages: PageModel[]): PageSelector[] {
  if (sel.rangeCount === 0 || sel.isCollapsed) return []
  const range = sel.getRangeAt(0)
  const pageOf = (n: Node): PageModel | undefined => {
    const el = n instanceof HTMLElement ? n : n.parentElement
    const pageEl = el?.closest<HTMLElement>('[data-page]')
    return pages.find((p) => p.el === pageEl)
  }
  const first = pageOf(range.startContainer)
  const last = pageOf(range.endContainer)
  if (!first || !last) return []

  const out: PageSelector[] = []

  for (const page of pages.filter(
    (p) => p.pageNumber >= first.pageNumber && p.pageNumber <= last.pageNumber
  )) {
    const start =
      page === first ? charOffset(page, range.startContainer, range.startOffset, false) : 0
    const end =
      page === last ? charOffset(page, range.endContainer, range.endOffset, true) : page.text.length
    if (end <= start) continue

    const box = page.el.getBoundingClientRect()
    const rects = mergeLineRects(textRects(range, page.textLayerEl)).map((r) => {
      const [x0, y0] = page.viewport.convertToPdfPoint(r.left - box.left, r.bottom - box.top)
      const [x1, y1] = page.viewport.convertToPdfPoint(r.right - box.left, r.top - box.top)
      return [x0, y0, x1, y1].map((v) => Math.round(v * 100) / 100) as PageSelector['rects'][0]
    })

    out.push({
      page: page.pageNumber,
      start,
      end,
      exact: page.text.slice(start, end),
      prefix: page.text.slice(Math.max(0, start - QUOTE_CONTEXT), start),
      suffix: page.text.slice(end, end + QUOTE_CONTEXT),
      rects
    })
  }
  return out
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/**
 * Client rects of only the selected *text* inside one text layer.
 * `range.getClientRects()` also returns boxes of whole elements the range contains (canvases,
 * highlight overlays, page divs), so we measure each selected text node slice on its own.
 */
function textRects(range: Range, textLayerEl: HTMLElement): Box[] {
  const out: Box[] = []
  const walker = document.createTreeWalker(textLayerEl, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!range.intersectsNode(n)) continue
    const len = n.textContent?.length ?? 0
    const sub = document.createRange()
    sub.setStart(n, n === range.startContainer ? range.startOffset : 0)
    sub.setEnd(n, n === range.endContainer ? range.endOffset : len)
    if (sub.collapsed) continue
    for (const r of sub.getClientRects()) {
      if (r.width > 0.5 && r.height > 0.5) out.push(r)
    }
  }
  return out
}

/** Merge rects that sit on the same line and touch or overlap horizontally. */
export function mergeLineRects(rects: Box[], gap = 3): Box[] {
  const sorted = [...rects].sort((a, b) => a.top - b.top || a.left - b.left)
  const out: Box[] = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    const overlapY = last ? Math.min(last.bottom, r.bottom) - Math.max(last.top, r.top) : 0
    const sameLine = last && overlapY > 0.5 * Math.min(last.bottom - last.top, r.bottom - r.top)
    if (last && sameLine && r.left <= last.right + gap && r.right >= last.left - gap) {
      last.left = Math.min(last.left, r.left)
      last.right = Math.max(last.right, r.right)
      last.top = Math.min(last.top, r.top)
      last.bottom = Math.max(last.bottom, r.bottom)
    } else {
      out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })
    }
  }
  return out
}

/** Whitespace-insensitive comparison: does our offset slice match what the browser selected? */
export function sameText(a: string, b: string): boolean {
  const norm = (s: string): string => s.replace(/\s+/g, '')
  return norm(a) === norm(b)
}
