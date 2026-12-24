import { describe, expect, it } from 'vitest'
import { cleanDoi, findPaperIds, parseIdentifier } from '../../src/shared/identifiers'

const find = (page1: string, rest: Partial<Parameters<typeof findPaperIds>[0]> = {}): unknown =>
  findPaperIds({ pdfInfo: [], fileName: 'paper.pdf', pages: [page1], ...rest })

const none = { doi: null, arxivId: null, arxivVersion: null }

describe('cleanDoi', () => {
  it.each([
    ['10.1145/3290605.3300233.', '10.1145/3290605.3300233'],
    ['10.1016/0022-0000(85)90041-3', '10.1016/0022-0000(85)90041-3'],
    ['10.1000/abc).', '10.1000/abc'],
    ['10.1000/ABC;', '10.1000/abc']
  ])('%s', (raw, expected) => expect(cleanDoi(raw)).toBe(expected))
})

describe('findPaperIds', () => {
  it('reads new and old arXiv ids with their version', () => {
    expect(find('arXiv:1706.03762v5 [cs.CL]')).toEqual({
      doi: null,
      arxivId: '1706.03762',
      arxivVersion: 5
    })
    expect(find('arXiv:math.GT/0309136 v1')).toMatchObject({ arxivId: 'math.gt/0309136' })
    expect(find('arXiv:hep-th/9901001v3')).toMatchObject({
      arxivId: 'hep-th/9901001',
      arxivVersion: 3
    })
  })

  it('treats an arXiv DOI as an arXiv id', () => {
    expect(find('https://doi.org/10.48550/arXiv.2106.09685')).toEqual({
      doi: null,
      arxivId: '2106.09685',
      arxivVersion: null
    })
  })

  it('ignores ids in the reference list', () => {
    expect(find('A paper\nReferences\n[1] doi:10.1000/other arXiv:1111.11111')).toEqual(none)
  })

  it('prefers page 1 over the PDF metadata, and both over later pages', () => {
    const sources = { pdfInfo: ['doi:10.1000/info'], pages: ['no id', 'doi 10.1000/page2'] }
    expect(find('', sources)).toMatchObject({ doi: '10.1000/info' })
    expect(
      find('', { ...sources, pages: ['doi 10.1000/page1', 'doi 10.1000/page2'] })
    ).toMatchObject({ doi: '10.1000/page1' })
  })

  it('falls back to the file name', () => {
    expect(find('', { fileName: '2106.09685v2.pdf' })).toMatchObject({
      arxivId: '2106.09685',
      arxivVersion: 2
    })
  })

  it('does not mistake ordinary numbers for ids', () => {
    expect(find('Table 1234.56789 shows 10.5 / 3 units')).toEqual(none)
  })
})

describe('parseIdentifier', () => {
  it.each([
    ['https://arxiv.org/abs/1706.03762', '1706.03762'],
    ['https://arxiv.org/pdf/1706.03762v7', '1706.03762'],
    ['1706.03762', '1706.03762']
  ])('%s', (input, arxivId) => expect(parseIdentifier(input)).toMatchObject({ arxivId }))

  it('returns null for anything else', () => expect(parseIdentifier('hello')).toBeNull())
})
