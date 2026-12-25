import type { Correction } from '../../shared/search'

/** One thing the user typed: a word, or a phrase in quotes. */
export interface SearchTerm {
  text: string
  /** The last word may still be half typed, so it also matches longer words. One letter is too few. */
  isPrefix: boolean
  isPhrase: boolean
}

/** Finds words the library does contain that are like one it doesn't. */
export interface SpellingHelp {
  similarTo(word: string, isPrefix: boolean): string[]
}

export interface TextQuery {
  /** FTS5 expressions, one per term. */
  terms: string[]
  corrections: Correction[]
}

const HAS_WORD = /[\p{L}\p{N}]/u

export function parseTerms(input: string): SearchTerm[] {
  const parts = [...input.matchAll(/"([^"]*)"?|[^\s"]+/g)]
    .map(([whole, phrase]) => ({ text: phrase ?? whole, isPhrase: phrase !== undefined }))
    .filter(({ text }) => HAS_WORD.test(text))
  return parts.map((part, index) => ({
    ...part,
    isPrefix: index === parts.length - 1 && !part.isPhrase && part.text.length > 1
  }))
}

export function buildTextQuery(input: string, spelling: SpellingHelp): TextQuery {
  const corrections: Correction[] = []
  const terms = parseTerms(input).map((term) => {
    const used = term.isPhrase ? [] : spelling.similarTo(term.text, term.isPrefix)
    if (used.length === 0) return expression(term)
    corrections.push({ typed: term.text, used })
    return `(${used.map(quote).join(' OR ')})`
  })
  return { terms, corrections }
}

/** Quoting keeps every character the user types from being read as FTS5 syntax. */
const quote = (text: string): string => `"${text.replaceAll('"', ' ')}"`
const expression = ({ text, isPrefix }: SearchTerm): string => quote(text) + (isPrefix ? '*' : '')
