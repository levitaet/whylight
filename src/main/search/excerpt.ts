import type { TextPart } from '../../shared/search'

/** Noncharacters, which no document can contain, so they are safe to put around matches. */
export const MATCH_START = '\u{fdd0}'
export const MATCH_END = '\u{fdd1}'

export interface Range {
  start: number
  end: number
}

export interface MarkedText {
  text: string
  matches: Range[]
}

/** Longest distance between matches that are shown together. */
const WINDOW = 160
const CONTEXT = 70

/** Reads the output of FTS5's `highlight()`. */
export function readMarks(marked: string): MarkedText {
  const matches: Range[] = []
  let text = ''
  for (const piece of marked.split(MATCH_START)) {
    const end = piece.indexOf(MATCH_END)
    if (end < 0) {
      text += piece
      continue
    }
    matches.push({ start: text.length, end: text.length + end })
    text += piece.slice(0, end) + piece.slice(end + 1)
  }
  return { text, matches }
}

export function toParts({ text, matches }: MarkedText, from = 0, to = text.length): TextPart[] {
  const parts: TextPart[] = []
  let at = from
  const push = (end: number, isMatch: boolean): void => {
    if (end > at) parts.push({ text: text.slice(at, end).replace(/\s+/g, ' '), isMatch })
    at = Math.max(at, end)
  }
  for (const { start, end } of matches) {
    if (start < from || end > to) continue
    push(start, false)
    push(end, true)
  }
  push(to, false)
  return parts
}

/** The shortest stretch with the most different matching words. */
export function bestPassage({ text, matches }: MarkedText): Range | null {
  let best: { range: Range; words: number } | null = null
  matches.forEach((first, index) => {
    const words = new Set<string>()
    let { end } = first
    for (const match of matches.slice(index)) {
      if (match.end - first.start > WINDOW) break
      const word = text.slice(match.start, match.end).toLowerCase()
      if (!words.has(word)) end = match.end
      words.add(word)
    }
    const range = { start: first.start, end }
    const isBetter =
      !best ||
      words.size > best.words ||
      (words.size === best.words && lengthOf(range) < lengthOf(best.range))
    if (isBetter) best = { range, words: words.size }
  })
  return (best as { range: Range } | null)?.range ?? null
}

const lengthOf = ({ start, end }: Range): number => end - start

/** A passage with some words around it. */
export function excerptAround(marked: MarkedText, passage: Range): TextPart[] {
  const { text } = marked
  const from = wordStart(text, passage.start - CONTEXT)
  const to = wordEnd(text, passage.end + CONTEXT)
  const parts = toParts(marked, from, to)
  if (from > 0) parts.unshift({ text: '… ', isMatch: false })
  if (to < text.length) parts.push({ text: ' …', isMatch: false })
  return parts
}

/** The start of a text, for when nothing in it matched. */
export function opening(text: string): TextPart[] {
  return excerptAround({ text, matches: [] }, { start: 0, end: WINDOW })
}

function wordStart(text: string, near: number): number {
  if (near <= 0) return 0
  const space = text.slice(near).search(/\s/)
  return space < 0 ? near : near + space + 1
}

function wordEnd(text: string, near: number): number {
  if (near >= text.length) return text.length
  const space = text.slice(0, near).search(/\s\S*$/)
  return space < 0 ? near : space
}
