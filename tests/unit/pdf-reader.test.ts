import { describe, expect, it } from 'vitest'
import { findPaperIds } from '../../src/shared/identifiers'
import { createPdfReader, fixture } from '../helpers/pdf'

const reader = createPdfReader()

describe('PdfjsReader', () => {
  it('reads text, title and ids from a two-column paper', async () => {
    const paper = await reader.analyze(fixture('lanterns-v1.pdf'))
    expect(paper.pageCount).toBe(paper.pages.length)
    expect(paper.titleGuess).toBe(
      'Lanterns in the Margin: Why Readers Forget Their Own Annotations'
    )
    expect(paper.pages[0]).toContain('Readers mark far more than they later use.')
    expect(findPaperIds({ pdfInfo: paper.info, fileName: 'x.pdf', pages: paper.pages })).toEqual({
      doi: '10.5555/lanterns.2026.7',
      arxivId: '2601.01234',
      arxivVersion: 1
    })
  })

  it('returns empty pages for a scan', async () => {
    const scan = await reader.analyze(fixture('scan.pdf'))
    expect(scan).toMatchObject({ pageCount: 1, pages: [''], titleGuess: null })
  })

  it('measures one box per line, inside the right column', async () => {
    const path = fixture('lanterns-v1.pdf')
    const { pages } = await reader.analyze(path)
    const start = pages[0].indexOf('Readers mark far more')
    const end = pages[0].indexOf('for one year') + 'for one year'.length
    const [anchor] = await reader.measure(path, [{ page: 1, start, end }])
    expect(anchor.rects.length).toBeGreaterThan(1)
    for (const [left, bottom, right, top] of anchor.rects) {
      expect(left).toBeGreaterThanOrEqual(63)
      expect(right).toBeLessThan(300)
      expect(top - bottom).toBeCloseTo(11, 0)
    }
  })

  it('rejects a file that is not a PDF', async () => {
    await expect(reader.analyze(fixture('../../package.json'))).rejects.toThrow()
  })
})
