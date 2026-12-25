import { PDFDocument, StandardFonts } from 'pdf-lib'
import { expect, it } from 'vitest'
import { letterWidthsOf } from '../../src/renderer/src/reader/letter-widths'
import { measuredLetterEdges, measureRange } from '../../src/shared/page-text'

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

it.each([1, 1.4])('knows every letter of a line with spaces %s times as wide', async (stretch) => {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRoman)
  const letterWidths = new Map(
    SENTENCES.join('')
      .split('')
      .map((letter): [string, number] => [letter, font.widthOfTextAtSize(letter, 1000)])
  )
  const printed = (letter: string): number =>
    (letterWidths.get(letter)! / 100) * (letter === ' ' ? stretch : 1)
  for (const str of SENTENCES) {
    const width = str.split('').reduce((sum, letter) => sum + printed(letter), 0)
    const edges = measuredLetterEdges({ str, transform: [10, 0, 0, 10, 0, 0], width }, letterWidths)
    let right = 0
    str.split('').forEach((letter, index) => {
      right += printed(letter)
      expect(edges[index + 1] * width).toBeCloseTo(right, 6)
    })
  }
})

it('reads letter widths by font from the drawing instructions', () => {
  const ops = { setFont: 1, showText: 2 }
  const glyph = (unicode: string, width: number): object => ({ unicode, width })
  const fonts = letterWidthsOf(
    {
      fnArray: [1, 2, 99, 1, 2, 1, 2],
      argsArray: [
        ['body', 10],
        [[glyph('a', 444), -250, null, glyph('b', 500)]],
        null,
        ['title', 18],
        [[glyph('a', 600)]],
        ['body', 10],
        [[glyph('c', 440)]]
      ]
    },
    ops
  )
  expect([...fonts.get('body')!]).toEqual([
    ['a', 444],
    ['b', 500],
    ['c', 440]
  ])
  expect([...fonts.get('title')!]).toEqual([['a', 600]])
})
