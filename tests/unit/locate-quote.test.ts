import { beforeAll, describe, expect, it } from 'vitest'
import { QuoteLocator, type LocatedQuote } from '../../src/main/library/locate-quote'
import { createPdfReader, fixture } from '../helpers/pdf'

const quote = (
  quoteExact: string,
  quotePrefix = '',
  quoteSuffix = ''
): Parameters<QuoteLocator['locate']>[0] => ({ quoteExact, quotePrefix, quoteSuffix })

const textOf = (pages: string[], located: LocatedQuote | null): string | undefined =>
  located?.ranges.map(({ page, start, end }) => pages[page - 1].slice(start, end)).join('|')

describe('QuoteLocator', () => {
  it('ignores line breaks, hyphenation and ligatures', () => {
    const pages = ['The ﬁrst anno-\ntation was kept.']
    const located = new QuoteLocator(pages).locate(quote('first annotation was'), 1)
    expect(textOf(pages, located)).toBe('ﬁrst anno-\ntation was')
    expect(located?.isExact).toBe(true)
  })

  it('uses the context to choose between repeated quotes', () => {
    const pages = ['we find it works. they say it works. nobody says it works.']
    const located = new QuoteLocator(pages).locate(quote('it works', 'they say ', '. nobody'), 1)
    expect(located?.ranges[0].start).toBe(pages[0].indexOf('they say ') + 9)
  })

  it('prefers the nearest page when the context is equal', () => {
    const pages = ['same sentence here', 'filler', 'same sentence here']
    const located = new QuoteLocator(pages).locate(quote('same sentence here'), 3)
    expect(located?.ranges[0].page).toBe(3)
  })

  it('finds a quote that crosses a page', () => {
    const pages = ['a thought that starts here', 'and ends over there']
    const located = new QuoteLocator(pages).locate(quote('starts here\nand ends'), 1)
    expect(textOf(pages, located)).toBe('starts here|and ends')
  })

  it('does not place a short, common quote on faith', () => {
    const pages = ['the cat and the dog']
    expect(new QuoteLocator(pages).locate(quote('the', 'under ', ' bridge'), 1)).toBeNull()
  })

  it('returns null for missing or empty quotes', () => {
    const locator = new QuoteLocator(['something completely different is printed here'])
    expect(locator.locate(quote('a passage that was removed'), 1)).toBeNull()
    expect(locator.locate(quote(''), 1)).toBeNull()
  })
})

describe('QuoteLocator on two versions of one paper', () => {
  let v1: string[]
  let v2: string[]
  beforeAll(async () => {
    const reader = createPdfReader()
    v1 = (await reader.analyze(fixture('lanterns-v1.pdf'))).pages
    v2 = (await reader.analyze(fixture('lanterns-v2.pdf'))).pages
  })

  /** Quotes `words` as they are laid out in version 1, then looks for them in version 2. */
  function carryOver(words: string): LocatedQuote | null {
    const inV1 = new QuoteLocator(v1).locate(quote(words), 1)
    expect(inV1?.isExact, `"${words}" is in version 1`).toBe(true)
    const [{ page, start, end }] = inV1!.ranges
    const text = v1[page - 1]
    return new QuoteLocator(v2).locate(
      quote(text.slice(start, end), text.slice(start - 32, start), text.slice(end, end + 32)),
      page
    )
  }

  it('re-attaches text that only moved', () => {
    const words = 'Months later the mark remains and the thought behind it is gone.'
    const located = carryOver(words)
    expect(located?.isExact).toBe(true)
    expect(textOf(v2, located)?.replace(/\s+/g, ' ')).toBe(words)
  })

  it('re-attaches a sentence that was slightly reworded', () => {
    const located = carryOver('a reason of four words worked as well as a reason of forty')
    expect(located?.isExact).toBe(false)
    expect(textOf(v2, located)?.replace(/\s+/g, ' ')).toBe(
      'a reason of four words worked just as well as one of forty'
    )
  })

  it('does not invent a place for a sentence that was removed', () => {
    expect(
      carryOver('Colour alone helped only when the reader had kept to a fixed scheme')
    ).toBeNull()
  })
})
