import { BlendMode, PDFDocument, rgb } from 'pdf-lib'
import type { Highlight, HighlightKind } from '../../shared/entities'

/** A report with, optionally, the paper after it. The highlights become part of the pages. */
export async function appendHighlightedPaper(
  report: Uint8Array,
  paper: Uint8Array,
  highlights: readonly Highlight[],
  kinds: readonly HighlightKind[]
): Promise<Uint8Array> {
  const [target, source] = await Promise.all([PDFDocument.load(report), loadPaper(paper)])
  drawHighlights(source, highlights, kinds)
  for (const page of await target.copyPages(source, source.getPageIndices())) target.addPage(page)
  return target.save()
}

async function loadPaper(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes)
  } catch (error) {
    if (error instanceof Error && /encrypt/i.test(error.message)) {
      throw new Error('This paper is protected, so it cannot be added to the report', {
        cause: error
      })
    }
    throw error
  }
}

function drawHighlights(
  document: PDFDocument,
  highlights: readonly Highlight[],
  kinds: readonly HighlightKind[]
): void {
  const pages = document.getPages()
  const colorOf = new Map(kinds.map(({ id, color }) => [id, color]))
  for (const { anchors, anchorState, color, kindId, type } of highlights) {
    if (anchorState === 'orphan') continue
    const paint = parseColor(color ?? colorOf.get(kindId) ?? '#f2c94c')
    for (const { page, rects } of anchors) {
      for (const [x0, y0, x1, y1] of rects) {
        const box = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
        pages[page - 1]?.drawRectangle(
          type === 'area'
            ? { ...box, borderColor: paint, borderWidth: 1.5 }
            : { ...box, color: paint, opacity: 0.55, blendMode: BlendMode.Multiply }
        )
      }
    }
  }
}

function parseColor(hex: string): ReturnType<typeof rgb> {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  return rgb(red, green, blue)
}
