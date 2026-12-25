import type { PdfRect } from './entities'

/** The parts of a pdf.js text item Whylight uses. */
export interface PageTextItem {
  str: string
  hasEOL: boolean
  /** [a, b, c, d, x, y]: position and size of the text in PDF points. */
  transform: number[]
  width: number
  /** pdf.js's id of the font. */
  fontName?: string
}

/** The width of each letter of a font, in thousandths of the font size. */
export type LetterWidths = ReadonlyMap<string, number>

export interface PageText {
  text: string
  /** Offset in `text` where each item starts. */
  itemStart: number[]
}

/**
 * Must match how pdf.js's viewer extracts text, or offsets measured in the reader would not fit the
 * text indexed by main (docs/decisions/0005-pdfjs-viewer.md).
 */
export const TEXT_CONTENT_OPTIONS = { includeMarkedContent: true, disableNormalization: true }

export function buildPageText(items: readonly Pick<PageTextItem, 'str' | 'hasEOL'>[]): PageText {
  const itemStart: number[] = []
  let text = ''
  for (const { str, hasEOL } of items) {
    itemStart.push(text.length)
    text += hasEOL ? `${str}\n` : str
  }
  return { text, itemStart }
}

const ASCENT = 0.8
const DESCENT = 0.22

/** One box per line for a text range. */
export function measureRange(
  items: readonly PageTextItem[],
  start: number,
  end: number
): PdfRect[] {
  const { itemStart } = buildPageText(items)
  const lines: PdfRect[] = []
  items.forEach(({ str, transform, width }, index) => {
    const from = Math.max(0, start - itemStart[index])
    const to = Math.min(str.length, end - itemStart[index])
    if (from >= to || str.trim() === '') return
    const [, , , , x, y] = transform
    const size = Math.hypot(transform[2], transform[3])
    const at = letterEdges(str)
    const box: PdfRect = [
      x + width * at[from],
      y - size * DESCENT,
      x + width * at[to],
      y + size * ASCENT
    ]
    const line = lines.at(-1)
    if (line && isSameLine(line, box)) extend(line, box)
    else lines.push(box)
  })
  return lines.map(roundRect)
}

/** Typical widths of letters in print, in thousandths of the font size. Others count as 500. */
const LETTER_WIDTHS: readonly (readonly [letters: string, width: number])[] = [
  [" .,;:'|", 260],
  ['ijl', 278],
  ['ftrI!()[]-', 333],
  ['sJ', 400],
  ['acez?', 444],
  ['ABCDEFGHKLNOPQRSTUVXYZw', 690],
  ['m', 778],
  ['MW%@—', 920]
]
const widthOf = new Map<string, number>(
  LETTER_WIDTHS.flatMap(([letters, width]) =>
    [...letters].map((letter): [string, number] => [letter, width])
  )
)

const typicalWidth = (letter: string): number => widthOf.get(letter) ?? 500

/**
 * Where each letter begins, from 0 to 1, and where the last one ends. A PDF only gives the width of
 * the whole piece of text, so this is an estimate.
 */
function letterEdges(text: string): number[] {
  return edgesOf(text.split('').map(typicalWidth))
}

/** Wider or narrower spaces than these, in thousandths, mean the letters were stretched too. */
const SPACE_LIMITS = [80, 1500] as const

/** Like `letterEdges`, but exact when the widths of the font's letters are known. */
export function measuredLetterEdges(
  { str, transform, width }: Pick<PageTextItem, 'str' | 'transform' | 'width'>,
  widths: LetterWidths
): number[] {
  const letters = str.split('').map((letter) => widths.get(letter) ?? typicalWidth(letter))
  const isSpace = str.split('').map((letter) => letter === ' ')
  const spaces = isSpace.filter(Boolean).length
  // Justified text only stretches its spaces, so they share whatever the letters leave over.
  const size = Math.hypot(transform[0], transform[1])
  const rest = letters.reduce(
    (sum, letter, index) => (isSpace[index] ? sum : sum - letter),
    (width / size) * 1000
  )
  const space = rest / spaces
  if (spaces === 0 || space < SPACE_LIMITS[0] || space > SPACE_LIMITS[1]) return edgesOf(letters)
  return edgesOf(letters.map((letter, index) => (isSpace[index] ? space : letter)))
}

function edgesOf(widths: readonly number[]): number[] {
  const edges = [0]
  for (const width of widths) edges.push(edges[edges.length - 1] + width)
  const total = edges[widths.length]
  return edges.map((edge) => (total > 0 ? edge / total : 0))
}

/** The text of the characters whose centers are in a box, line by line. */
export function textWithin(items: readonly PageTextItem[], [x0, y0, x1, y1]: PdfRect): string {
  let text = ''
  for (const { str, hasEOL, transform, width } of items) {
    const [, , , , x, y] = transform
    const center = y + (Math.hypot(transform[2], transform[3]) * (ASCENT - DESCENT)) / 2
    if (center >= y0 && center <= y1) {
      const edges = letterEdges(str)
      text += str
        .split('')
        .filter((_, index) => {
          const at = x + (width * (edges[index] + edges[index + 1])) / 2
          return at >= x0 && at <= x1
        })
        .join('')
    }
    if (hasEOL) text += '\n'
  }
  return text
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

function isSameLine(line: PdfRect, box: PdfRect): boolean {
  const overlap = Math.min(line[3], box[3]) - Math.max(line[1], box[1])
  const height = Math.min(line[3] - line[1], box[3] - box[1])
  const gap = box[0] - line[2]
  return overlap > height / 2 && gap < height * 2 && gap > -height
}

function extend(line: PdfRect, box: PdfRect): void {
  line[0] = Math.min(line[0], box[0])
  line[1] = Math.min(line[1], box[1])
  line[2] = Math.max(line[2], box[2])
  line[3] = Math.max(line[3], box[3])
}

export function roundRect(rect: PdfRect): PdfRect {
  return rect.map((value) => Math.round(value * 100) / 100) as PdfRect
}
