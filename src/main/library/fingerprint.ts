import { createHash } from 'node:crypto'

const SAMPLE_LENGTH = 3000
const MIN_LENGTH = 200

/**
 * Identifies a paper's text regardless of the file around it: two downloads of the same version
 * match even when their bytes differ. Null for scans and nearly empty documents.
 */
export function fingerprintOf(pages: readonly string[]): string | null {
  let sample = ''
  for (const page of pages) {
    sample += page
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '')
    if (sample.length >= SAMPLE_LENGTH) break
  }
  if (sample.length < MIN_LENGTH) return null
  return createHash('sha256').update(sample.slice(0, SAMPLE_LENGTH)).digest('hex')
}
