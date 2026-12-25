/** The same person or venue written with other accents, capitals or punctuation. */
export const nameKey = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** "J. Sun" could be anyone. */
export const isFullName = (name: string): boolean =>
  nameKey(name)
    .split(' ')
    .filter((word) => word.length > 1).length >= 2
