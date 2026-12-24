import type { PageAnchor } from '../../shared/entities'

export interface PdfAnalysis {
  pageCount: number
  /** Text of every page, in order. Scanned pages have an empty string. */
  pages: string[]
  /** Text fields from the PDF's own metadata: title, subject, keywords. */
  info: string[]
  /** Largest text at the top of page 1, or null when nothing stands out. */
  titleGuess: string | null
}

export type TextSpan = Pick<PageAnchor, 'page' | 'start' | 'end'>

/** Reads PDFs without a window. Implemented by a worker thread, and directly in tests. */
export interface PdfReader {
  analyze(path: string): Promise<PdfAnalysis>
  /** Adds the geometry to text ranges. */
  measure(path: string, spans: TextSpan[]): Promise<PageAnchor[]>
}
