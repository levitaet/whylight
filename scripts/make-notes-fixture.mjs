// Generates tests/fixtures/handwritten-notes.pdf, which looks like notes exported from a tablet.
// Usage: node scripts/make-notes-fixture.mjs
//   page 1  pen strokes over an invisible layer of recognized text, with one word read wrongly
//   page 2  only strokes, like handwriting that was never recognized
import { writeFileSync } from 'node:fs'
import {
  LineCapStyle,
  PDFDocument,
  rgb,
  setTextRenderingMode,
  StandardFonts,
  TextRenderingMode
} from 'pdf-lib'

const PAGE = { width: 595, height: 842 }
const INK = rgb(0.13, 0.22, 0.5)
const RULE = rgb(0.8, 0.86, 0.92)
const LETTER_HEIGHT = 4.2
const FIXED_DATE = new Date('2026-01-01T00:00:00Z')

/** Pen strokes per letter: points as "xy" on a grid, y up from the baseline, "," lifts the pen. */
const STROKES = {
  a: '33 13 01 10 31 33 30',
  b: '05 00 02 23 31 10 00',
  c: '33 13 01 10 30',
  d: '33 13 01 10 32,35 30',
  e: '02 32 23 03 01 10 30',
  f: '35 25 14 10,03 33',
  g: '33 13 01 11 33 3a 0a',
  h: '05 00 02 23 32 30',
  i: '03 00,05 05',
  k: '05 00,33 01,12 30',
  l: '05 01 10',
  m: '03 00 02 13 22 20 22 33 42 40',
  n: '03 00 02 23 32 30',
  o: '13 01 10 21 32 13',
  p: '03 0a,02 23 31 10 00',
  r: '03 00 02 23',
  s: '33 13 02 31 20 00',
  t: '15 11 20,03 33',
  u: '03 01 10 31 33 30',
  v: '03 10 33',
  w: '03 10 22 30 43',
  x: '03 30,33 00',
  y: '03 11 33,33 1a',
  1: '04 15 10',
  2: '04 15 34 00 30',
  3: '05 35 13 32 20 00',
  7: '05 35,35 10',
  '=': '03 33,01 31',
  '%': '35 00,05 04,31 30',
  ':': '03 03,00 00',
  '?': '04 15 34 12 11,10 10',
  '!': '15 12,10 10'
}

/** The second text is what the tablet read, when that is something else. */
const LINES = [
  { top: 118, written: 'lantern problem = mark without a why' },
  { top: 158, written: 'ask ada: same for diagrams?' },
  { top: 258, written: '71% vs 23% = huge!', recognized: '71% vs 23% = hugs!' },
  { top: 298, written: 'try it with my thesis notes' }
]

const document = await PDFDocument.create()
document.setTitle('Notes')
document.setCreationDate(FIXED_DATE)
document.setModificationDate(FIXED_DATE)
const font = await document.embedFont(StandardFonts.Helvetica)

function addPage() {
  const page = document.addPage([PAGE.width, PAGE.height])
  for (let y = 64; y < PAGE.height - 40; y += 20) {
    const [start, end] = [40, PAGE.width - 40].map((x) => ({ x, y }))
    page.drawLine({ start, end, thickness: 0.4, color: RULE })
  }
  return page
}

/** Joins points with curves that pass through the middle of each segment, as a pen would. */
function toPath(points) {
  // A dot needs some length, or it isn't drawn.
  if (`${points[0]}` === `${points[1]}`) points[1] = [points[0][0] + 0.2, points[0][1]]
  if (points.length === 2) return `M ${points[0]} L ${points[1]}`
  const middle = ([ax, ay], [bx, by]) => [(ax + bx) / 2, (ay + by) / 2]
  const curves = points
    .slice(1, -1)
    .map((point, index) =>
      index === points.length - 3
        ? `Q ${point} ${points.at(-1)}`
        : `Q ${point} ${middle(point, points[index + 2])}`
    )
  return `M ${points[0]} ${curves.join(' ')}`
}

/** Returns where the pen ends. */
function write(page, text, left, top) {
  let x = left
  for (const [index, letter] of [...text].entries()) {
    const strokes = STROKES[letter]?.split(',') ?? []
    let width = 1.4
    for (const stroke of strokes) {
      const points = stroke.split(' ').map(([column, row]) => {
        const height = row === 'a' ? -2 : Number(row)
        width = Math.max(width, Number(column))
        const wobble = Math.sin(index * 2.3 + height) * 0.5
        return [Number(column) * LETTER_HEIGHT + height * 0.7 + wobble, -height * LETTER_HEIGHT]
      })
      page.drawSvgPath(toPath(points), {
        x,
        y: PAGE.height - top + Math.sin(index * 1.3),
        borderColor: INK,
        borderWidth: 1.5,
        borderLineCap: LineCapStyle.Round
      })
    }
    x += width * LETTER_HEIGHT + 3.4
  }
  return x
}

const recognizedPage = addPage()
for (const { top, written, recognized = written } of LINES) {
  const end = write(recognizedPage, written, 60, top)
  recognizedPage.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible))
  recognizedPage.drawText(recognized, {
    x: 60,
    y: PAGE.height - top,
    size: ((end - 60) / font.widthOfTextAtSize(recognized, 100)) * 100,
    font
  })
  recognizedPage.pushOperators(setTextRenderingMode(TextRenderingMode.Fill))
}
write(addPage(), 'why do seven of forty differ?', 60, 118)

writeFileSync(
  new URL('../tests/fixtures/handwritten-notes.pdf', import.meta.url),
  await document.save({ useObjectStreams: false })
)
