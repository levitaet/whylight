import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import type { PdfRect } from '../../../shared/entities'
import { loadDocument } from './pdfjs'

interface OpenDocument {
  document: Promise<PDFDocumentProxy>
  close: () => void
  users: number
}

const open = new Map<string, OpenDocument>()

/** Several clips usually come from one PDF, so it's opened once and closed after the last one. */
export function useDocument(fileId: string): {
  document: Promise<PDFDocumentProxy>
  release: () => void
} {
  const entry = open.get(fileId) ?? openDocument(fileId)
  entry.users += 1
  open.set(fileId, entry)
  return {
    document: entry.document,
    release() {
      entry.users -= 1
      if (entry.users > 0) return
      open.delete(fileId)
      entry.close()
    }
  }
}

function openDocument(fileId: string): OpenDocument {
  let task: PDFDocumentLoadingTask | null = null
  let isClosed = false
  const document = window.whylight.library.readPdf(fileId).then((data) => {
    if (isClosed) throw new Error('Closed before it was read')
    task = loadDocument(data)
    return task.promise
  })
  const close = (): void => {
    isClosed = true
    void task?.destroy()
  }
  return { document, close, users: 0 }
}

/** Draws one part of a page as wide as asked, in CSS pixels. */
export async function drawClip(
  canvas: HTMLCanvasElement,
  document: PDFDocumentProxy,
  { page: number, rect }: { page: number; rect: PdfRect },
  width: number
): Promise<void> {
  const page = await document.getPage(number)
  const corners = (scale: number): { left: number; top: number; width: number; height: number } => {
    const viewport = page.getViewport({ scale })
    const [ax, ay] = viewport.convertToViewportPoint(rect[0], rect[1])
    const [bx, by] = viewport.convertToViewportPoint(rect[2], rect[3])
    return {
      left: Math.min(ax, bx),
      top: Math.min(ay, by),
      width: Math.abs(bx - ax),
      height: Math.abs(by - ay)
    }
  }
  const scale = (width / Math.max(corners(1).width, 1)) * window.devicePixelRatio
  const box = corners(scale)
  canvas.width = Math.ceil(box.width)
  canvas.height = Math.ceil(box.height)
  const viewport = page.getViewport({ scale, offsetX: -box.left, offsetY: -box.top })
  await page.render({ canvas, viewport }).promise
}
