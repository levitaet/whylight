import type { PDFPageProxy } from 'pdfjs-dist'
import type { LetterWidths } from '../../../shared/page-text'

/** What Whylight uses of a glyph in pdf.js's drawing instructions. */
interface Glyph {
  unicode: string
  /** In thousandths of the font size. */
  width: number
}

interface DrawingInstructions {
  fnArray: number[]
  argsArray: unknown[]
}

/** The width of every letter a page prints, by font. pdf.js's text items only have a total width. */
export function letterWidthsOf(
  { fnArray, argsArray }: DrawingInstructions,
  ops: { setFont: number; showText: number }
): Map<string, LetterWidths> {
  const fonts = new Map<string, Map<string, number>>()
  let widths = new Map<string, number>()
  fnArray.forEach((operation, index) => {
    if (operation === ops.setFont) {
      const [font] = argsArray[index] as [string]
      widths = fonts.get(font) ?? new Map()
      fonts.set(font, widths)
    } else if (operation === ops.showText) {
      const [glyphs] = argsArray[index] as [(Glyph | number | null)[]]
      for (const glyph of glyphs) {
        // Numbers move the next letter, which `letterEdges` sees as wider or narrower spaces.
        if (glyph && typeof glyph === 'object') widths.set(glyph.unicode, glyph.width)
      }
    }
  })
  return fonts
}

export async function loadLetterWidths(
  page: PDFPageProxy,
  ops: { setFont: number; showText: number }
): Promise<Map<string, LetterWidths>> {
  return letterWidthsOf(await page.getOperatorList(), ops)
}
