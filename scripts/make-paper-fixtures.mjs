// Generates the synthetic papers in tests/fixtures. Usage: node scripts/make-paper-fixtures.mjs
//   lanterns-v1.pdf  two columns, arXiv stamp, DOI
//   lanterns-v2.pdf  the same paper in one column: text moved, one sentence reworded, one removed
//   tides.pdf        a different paper, without any id
//   scan.pdf         a page without a text layer
import { writeFileSync } from 'node:fs'
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib'

const FOLDER = new URL('../tests/fixtures/', import.meta.url)
const PAGE = { width: 612, height: 792 }
const FIXED_DATE = new Date('2026-01-01T00:00:00Z')

const LANTERNS = {
  title: 'Lanterns in the Margin: Why Readers Forget Their Own Annotations',
  authors: 'Ada Moreno, Ravi Okafor and Lin Petersen',
  sections: [
    [
      'Abstract',
      'Readers mark far more than they later use. We follow forty readers for one year and find that highlights with a written reason are revisited three times as often as highlights without one.',
      'The effect holds across fields and does not depend on how long the reason is.'
    ],
    [
      '1 Introduction',
      'A highlight records where attention rested but not why. Months later the mark remains and the thought behind it is gone.',
      'We call this the lantern problem: the light is on, yet nobody remembers what it was meant to show.',
      'Earlier studies counted annotations. None of them asked whether the annotations still made sense to the person who wrote them.'
    ],
    [
      '2 Method',
      'Each participant read at least one paper a week in a tool that logged every mark. Half of them were asked for a short reason after each highlight.',
      'After six and twelve months we showed participants their own highlights and asked what each one had been for.',
      'We scored an answer as recovered when it matched the original reason or the notes taken on the same day.'
    ],
    [
      '3 Results',
      'Participants recovered the purpose of 71 percent of highlights with a reason and 23 percent of highlights without one.',
      'Length made no difference: a reason of four words worked as well as a reason of forty.',
      'Colour alone helped only when the reader had kept to a fixed scheme, which seven of forty did.'
    ],
    [
      '4 Limitations',
      'Our participants volunteered and knew that annotations were being studied, so they may have been more careful than usual.',
      'We did not measure whether recovered highlights led to better writing.'
    ],
    [
      '5 Conclusion',
      'Asking for a reason costs a few seconds and saves the highlight. Tools for reading should make the reason part of the mark.'
    ],
    ['References', 'B. Vance. Notes on notes. Journal of Reading, 2019. doi:10.5555/other.2019.1']
  ]
}

const LANTERNS_V2 = {
  ...LANTERNS,
  sections: LANTERNS.sections.map(([heading, ...paragraphs]) => [
    heading,
    ...(heading === '1 Introduction'
      ? ['Annotation is one of the oldest habits of scholarship, and one of the least examined.']
      : []),
    ...paragraphs
      .filter((text) => !text.startsWith('Colour alone helped'))
      .map((text) =>
        text.replace(
          'a reason of four words worked as well as a reason of forty',
          'a reason of four words worked just as well as one of forty'
        )
      )
  ])
}

const TIDES = {
  title: 'Counting Tides With Borrowed Clocks',
  authors: 'Noor Hall',
  sections: [
    [
      'Abstract',
      'Coastal stations keep poor time. We correct tide records using the clocks of passing ships and recover the phase of the main tide to within two minutes.'
    ],
    [
      '1 Data',
      'The records cover nine harbours between 1904 and 1931. Each ship reported its position and the local height of the water.'
    ]
  ]
}

async function newDocument(title) {
  const document = await PDFDocument.create()
  document.setTitle(title)
  document.setCreationDate(FIXED_DATE)
  document.setModificationDate(FIXED_DATE)
  return document
}

function wrap(text, font, size, width) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
    if (font.widthOfTextAtSize(longer, size) <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

async function writePaper(name, paper, { columns, size, stamp, doi }) {
  const document = await newDocument(paper.title)
  const body = await document.embedFont(StandardFonts.TimesRoman)
  const bold = await document.embedFont(StandardFonts.TimesRomanBold)
  const margin = 64
  const gutter = 24
  const width = (PAGE.width - 2 * margin - gutter * (columns - 1)) / columns
  const lineHeight = size * 1.35

  let page = document.addPage([PAGE.width, PAGE.height])
  let top = PAGE.height - 72
  for (const line of wrap(paper.title, bold, 18, PAGE.width - 2 * margin)) {
    page.drawText(line, { x: margin, y: top, size: 18, font: bold })
    top -= 23
  }
  page.drawText(paper.authors, { x: margin, y: top, size: 11, font: body })
  top -= 16
  if (doi) {
    page.drawText(`https://doi.org/${doi}`, { x: margin, y: top, size: 8, font: body })
    top -= 14
  }
  if (stamp) {
    const color = rgb(0.5, 0.5, 0.5)
    page.drawText(stamp, { x: 30, y: 260, size: 16, font: body, rotate: degrees(90), color })
  }
  top -= 14

  let column = 0
  let y = top
  const nextLine = () => {
    y -= lineHeight
    if (y > margin) return
    column += 1
    if (column === columns) {
      column = 0
      page = document.addPage([PAGE.width, PAGE.height])
      top = PAGE.height - 72
    }
    y = top
  }
  for (const [heading, ...paragraphs] of paper.sections) {
    page.drawText(heading, { x: margin + column * (width + gutter), y, size: size + 1, font: bold })
    nextLine()
    for (const paragraph of paragraphs) {
      for (const line of wrap(paragraph, body, size, width)) {
        page.drawText(line, { x: margin + column * (width + gutter), y, size, font: body })
        nextLine()
      }
    }
    nextLine()
  }
  writeFileSync(new URL(name, FOLDER), await document.save())
}

async function writeScan(name) {
  const document = await newDocument('')
  const page = document.addPage([PAGE.width, PAGE.height])
  // Grey bars where the lines of a scanned page would be.
  for (let line = 0; line < 40; line++) {
    const width = 400 + ((line * 37) % 68)
    page.drawRectangle({ x: 72, y: 700 - line * 15, width, height: 7, color: rgb(0.6, 0.6, 0.6) })
  }
  writeFileSync(new URL(name, FOLDER), await document.save())
}

await writePaper('lanterns-v1.pdf', LANTERNS, {
  columns: 2,
  size: 11,
  stamp: 'arXiv:2601.01234v1 [cs.HC] 3 Jan 2026',
  doi: '10.5555/lanterns.2026.7'
})
await writePaper('lanterns-v2.pdf', LANTERNS_V2, {
  columns: 1,
  size: 12.5,
  stamp: 'arXiv:2601.01234v2 [cs.HC] 9 Mar 2026'
})
await writePaper('tides.pdf', TIDES, { columns: 1, size: 12 })
await writeScan('scan.pdf')
