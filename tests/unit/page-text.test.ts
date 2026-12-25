import { PDFDocument, StandardFonts } from 'pdf-lib'
import { expect, it } from 'vitest'
import { measureRange } from '../../src/shared/page-text'

const SENTENCES = [
  'Readers mark far more than they later use. We follow',
  'WMAP and MMLU still fill little of this illicit list, 1904 to 1931',
  'the light is on, yet nobody remembers what it was meant to show'
]

it.each([StandardFonts.TimesRoman, StandardFonts.Helvetica])(
  'finds words in a line of %s to within a wide letter',
  async (name) => {
    const font = await (await PDFDocument.create()).embedFont(name)
    const widthOf = (text: string): number => font.widthOfTextAtSize(text, 10)
    for (const str of SENTENCES) {
      const item = { str, hasEOL: true, transform: [10, 0, 0, 10, 0, 0], width: widthOf(str) }
      for (let end = 1; end <= str.length; end++) {
        const [[, , right]] = measureRange([item], 0, end)
        expect(Math.abs(right - widthOf(str.slice(0, end))), str.slice(0, end)).toBeLessThan(7)
      }
    }
  }
)
