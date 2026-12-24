// Generates tests/fixtures/two-column-sample.pdf: a synthetic two-page, two-column paper.
// Lines are labelled L<n>/R<n> so tests can find exact spans. Usage: node scripts/make-two-column-fixture.mjs
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { writeFileSync } from 'node:fs'
const doc = await PDFDocument.create()
const font = await doc.embedFont(StandardFonts.TimesRoman)
const words =
  'the reader keeps every highlight with the reason it mattered so later searches find thinking not just text'.split(
    ' '
  )
for (let p = 0; p < 2; p++) {
  const page = doc.addPage([612, 792])
  page.drawText(`Page ${p + 1} title: Anchoring highlights in two columns`, {
    x: 72,
    y: 740,
    size: 14,
    font
  })
  for (let col = 0; col < 2; col++) {
    for (let line = 0; line < 40; line++) {
      const txt = Array.from(
        { length: 7 },
        (_, i) => words[(p * 97 + col * 41 + line * 7 + i) % words.length]
      ).join(' ')
      page.drawText(`${col ? 'R' : 'L'}${line} ${txt}`, {
        x: col ? 320 : 72,
        y: 700 - line * 15,
        size: 10,
        font
      })
    }
  }
}
writeFileSync(process.argv[2] ?? 'tests/fixtures/two-column-sample.pdf', await doc.save())
