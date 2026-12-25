import {
  measuredLetterEdges,
  type LetterWidths,
  type PageTextItem
} from '../../../shared/page-text'

/** pdf.js gives every `span` in its text layer a place of its own, so the pieces are not spans. */
const PIECE = 'text-piece'

/** Words, spaces, and every other sign by itself. */
const PIECES = /[\p{L}\p{M}\p{N}]+|\s+|[^]/gu

/**
 * Puts the invisible text people select exactly over the printed text. pdf.js writes each line in
 * another font and only makes its ends fit, so in between a selection could be a letter off.
 */
export function alignText(
  textDivs: readonly HTMLElement[],
  items: readonly PageTextItem[],
  fonts: ReadonlyMap<string, LetterWidths>
): void {
  const lines = textDivs.flatMap((div, index) => {
    const item = items[index]
    const widths = fonts.get(item?.fontName ?? '')
    if (!widths || !canAlign(div, item)) return []
    const { width, fontSize } = getComputedStyle(div)
    return {
      div,
      item,
      widths,
      // Before splitting, which loses the kerning between words and so makes the line wider.
      onScreen: div.getBoundingClientRect().width,
      ems: parseFloat(width) / parseFloat(fontSize)
    }
  })
  // Each step finishes for the whole page before the next, so the browser lays it out only twice.
  const split = lines.map(({ div, item, widths, onScreen, ems }) => {
    const pieces = (item.str.match(PIECES) ?? []).map((text) => {
      const piece = document.createElement(PIECE)
      piece.textContent = text
      return { piece, text }
    })
    div.replaceChildren(...pieces.map(({ piece }) => piece))
    return { pieces, onScreen, ems, edges: measuredLetterEdges(item, widths) }
  })
  const spacings = split.flatMap(({ pieces, onScreen, ems, edges }) => {
    let at = 0
    return pieces.map(({ piece, text }) => {
      const wanted = edges[at + text.length] - edges[at]
      const actual = piece.getBoundingClientRect().width / onScreen
      at += text.length
      return { piece, spacing: ((wanted - actual) * ems) / text.length }
    })
  })
  for (const { piece, spacing } of spacings) piece.style.letterSpacing = `${spacing.toFixed(4)}em`
}

/** Only plain horizontal lines that nothing else has changed, such as the marks of a search. */
function canAlign(div: HTMLElement, { str, transform }: PageTextItem): boolean {
  const isHorizontal = transform[1] === 0 && transform[2] === 0 && transform[0] > 0
  const isUntouched = div.childNodes.length === 1 && div.firstChild instanceof Text
  return isHorizontal && isUntouched && div.isConnected && str.length > 1 && div.dir !== 'rtl'
}
