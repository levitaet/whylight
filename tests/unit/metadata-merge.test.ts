import { describe, expect, it } from 'vitest'
import { mergeRecords } from '../../src/main/metadata/merge'
import { author } from '../../src/main/metadata/normalize'
import { isTitleIn, SAME_TITLE, titleScore } from '../../src/main/metadata/title-match'
import { record } from '../helpers/metadata'

describe('merging records', () => {
  it('prefers the publisher, except where another source knows better', () => {
    const { values } = mergeRecords([
      record('arxiv', { year: 2015, abstract: 'As the authors wrote it' }),
      record('openalex', { year: 2016, abstract: 'rebuilt', citationCount: 200 }),
      record('crossref', { year: 2016, pages: '770-778', citationCount: 100 })
    ])
    expect(values.year).toEqual({ value: 2016, source: 'crossref' })
    expect(values.pages).toEqual({ value: '770-778', source: 'crossref' })
    expect(values.abstract).toEqual({ value: 'As the authors wrote it', source: 'arxiv' })
    expect(values.citationCount).toEqual({ value: 200, source: 'openalex' })
    expect(values.isbn).toBeUndefined()
  })

  it('avoids titles in capitals when it can', () => {
    const shouted = record('crossref', { title: 'ATTENTION IS ALL YOU NEED' })
    const calm = record('dblp', { title: 'Attention Is All You Need' })
    expect(mergeRecords([shouted, calm]).values.title?.source).toBe('dblp')
    expect(mergeRecords([shouted]).values.title?.source).toBe('crossref')
  })

  it('takes the author order from one source and ids from all of them', () => {
    const { authors } = mergeRecords([
      record('crossref', {}, { authors: [author('Zoë Ruiz'), author('Ana Bell')] }),
      record('dblp', {}, { authors: [author('Ana Bell', { dblpId: '1/2' })] }),
      record('openalex', {}, { authors: [author('Zoe Ruiz', { orcid: '0000-1' })] })
    ])
    expect(authors).toMatchObject({
      source: 'crossref',
      value: [
        { name: 'Zoë Ruiz', orcid: '0000-1', dblpId: null },
        { name: 'Ana Bell', orcid: null, dblpId: '1/2' }
      ]
    })
  })

  it('names arXiv as the venue only when there is no other', () => {
    const arxiv = record(
      'arxiv',
      {},
      { venue: { name: 'arXiv', abbreviation: 'arXiv', type: 'preprint', issn: null } }
    )
    const scholar = record(
      'semantic_scholar',
      {},
      { venue: { name: 'Vision Conference', abbreviation: 'VC', type: 'conference', issn: null } }
    )
    expect(mergeRecords([arxiv, scholar]).venue?.value.name).toBe('Vision Conference')
    expect(mergeRecords([arxiv]).venue?.value.name).toBe('arXiv')
  })
})

describe('comparing titles', () => {
  it.each([
    ['Pre-training of Deep Networks', 'Pretraining of deep networks.'],
    ['Schrödinger’s ﬁlter', "Schrodinger's filter"]
  ])('"%s" is "%s"', (a, b) => expect(titleScore(a, b)).toBe(1))

  it.each([
    ['Attention Is All You Need', 'Attention Is Not All You Need'],
    ['Deep Learning', 'Deep Learning for Medical Image Analysis'],
    [
      'On the Complexity of Reading Annotated Documents, Part I',
      'On the Complexity of Reading Annotated Documents, Part II'
    ],
    ['A Survey of Graph Networks 2019', 'A Survey of Graph Networks 2020']
  ])('"%s" is not "%s"', (a, b) => expect(titleScore(a, b)).toBeLessThan(SAME_TITLE))

  it('scores empty titles as no match', () => {
    expect(titleScore('', 'Anything')).toBe(0)
    expect(titleScore('???', '!!!')).toBe(0)
  })

  it('finds a title in page text that breaks it over lines', () => {
    const page = 'Proceedings 2016\nDeep Residual Learn-\ning for Image Recognition\nKaiming He'
    expect(isTitleIn('Deep Residual Learning for Image Recognition', page)).toBe(true)
    expect(isTitleIn('Very Deep Convolutional Networks', page)).toBe(false)
  })
})
