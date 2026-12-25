import type { Paper } from '../../../shared/entities'
import { BIB_FIELDS, type BibField, type BibValues } from '../../../shared/metadata'

export interface FieldInput {
  field: BibField
  label: string
  type?: 'number' | 'long'
}

const LABELS: Record<BibField, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  abstract: 'Abstract',
  year: 'Year',
  publishedOn: 'Published on',
  volume: 'Volume',
  issue: 'Issue',
  pages: 'Pages',
  publisher: 'Publisher',
  doi: 'DOI',
  arxivId: 'arXiv id',
  arxivVersion: 'arXiv version',
  isbn: 'ISBN',
  url: 'Web page',
  openAccessUrl: 'Free PDF',
  language: 'Language',
  paperType: 'Type',
  keywords: 'Keywords',
  citationCount: 'Citations'
}
const NUMBERS = new Set<BibField>(['year', 'arxivVersion', 'citationCount'])
const LONG = new Set<BibField>(['title', 'abstract', 'keywords'])

export const FIELD_INPUTS: FieldInput[] = BIB_FIELDS.map((field) => ({
  field,
  label: LABELS[field],
  type: NUMBERS.has(field) ? 'number' : LONG.has(field) ? 'long' : undefined
}))

export type Draft = Record<BibField, string>

export const draftOf = (paper: Paper): Draft =>
  Object.fromEntries(BIB_FIELDS.map((field) => [field, String(paper[field] ?? '')])) as Draft

/** Only the fields that differ, so untouched ones aren't locked. */
export function changedValues(before: Draft, after: Draft): BibValues {
  const changed = BIB_FIELDS.filter((field) => after[field].trim() !== before[field].trim())
  return Object.fromEntries(
    changed.map((field) => {
      const text = after[field].trim()
      if (text === '') return [field, null]
      return [field, NUMBERS.has(field) ? Number(text) : text]
    })
  )
}
