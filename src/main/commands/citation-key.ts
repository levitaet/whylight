/** Words that say nothing about a paper. */
const SKIPPED = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'for', 'to', 'and', 'with', 'towards'])

const toAscii = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/ß/g, 'ss')
    .replace(/[øØ]/g, 'o')
    .replace(/[łŁ]/g, 'l')
    .replace(/[^\p{ASCII}]/gu, '')
    .toLowerCase()

/** Such as `he2016deep`: first author's family name, year, first meaningful word of the title. */
export function createCitationKey(
  author: string | null,
  year: number | null,
  title: string | null
): string {
  const family = toAscii(author ?? '')
    .split(/\s+/)
    .at(-1)
  const word = toAscii(title ?? '')
    .split(/[^a-z0-9]+/)
    .find((candidate) => candidate !== '' && !SKIPPED.has(candidate))
  const key = [family?.replace(/[^a-z0-9]/g, ''), year, word].filter(Boolean).join('')
  return key || 'paper'
}

/** Characters that both BibTeX and `\cite{a,b}` accept. */
export const isValidCitationKey = (key: string): boolean => /^[A-Za-z0-9_:.+/-]+$/.test(key)
