import type { Highlight, HighlightKind, Note, Paper, ReadThrough } from '../../shared/entities'
import type { ClipView } from '../../shared/research'
import { escapeMarkdown } from './markdown'

export interface ReportData {
  title: string
  paper: Paper
  authors: string[]
  venue: string | null
  kinds: HighlightKind[]
  /** In reading order. */
  highlights: Highlight[]
  readThroughs: ReadThrough[]
  notes: Note[]
  clips: ClipView[]
}

/** What a template can use. `{{kind:Name}}` takes the name of a highlight kind. */
const PLACEHOLDERS: Record<string, (data: ReportData, argument: string) => string> = {
  title: ({ title }) => escapeMarkdown(title),
  reference: reference,
  abstract: ({ paper }) => escapeMarkdown(paper.abstract ?? ''),
  summary: ({ readThroughs }) =>
    readThroughs
      .flatMap(({ takeaway }) => takeaway ?? [])
      .map(escapeMarkdown)
      .join('\n\n'),
  notes: ({ notes, clips }) =>
    [
      ...notes.map(({ body }) => body),
      ...clips.filter(({ isInExtraNotes }) => isInExtraNotes).map((clip) => clip.transcription)
    ]
      .filter((text) => text.trim() !== '')
      .map(escapeMarkdown)
      .join('\n\n'),
  highlights: (data) => list(data, data.highlights),
  kind: (data, name) => {
    const ids = data.kinds.filter((kind) => isSame(kind.name, name)).map(({ id }) => id)
    return list(
      data,
      data.highlights.filter(({ kindId }) => ids.includes(kindId))
    )
  }
}

export const PLACEHOLDER_NAMES = Object.keys(PLACEHOLDERS)

const PLACEHOLDER = /\{\{\s*([a-z]+)(?::([^}]*))?\s*\}\}/gi

/**
 * Fills in a template. A heading whose placeholders all come out empty is left out, but a heading
 * with nothing under it stays, because that is room to write.
 */
export function renderReport(template: string, data: ReportData): string {
  return splitSections(template)
    .flatMap(({ heading, body }) => {
      const hasPlaceholders = body.search(PLACEHOLDER) >= 0
      const filled = fill(body, data)
      if (heading !== null && hasPlaceholders && filled.trim() === '') return []
      return [heading === null ? filled : `${fill(heading, data)}\n${filled}`]
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .concat('\n')
}

const fill = (text: string, data: ReportData): string =>
  text.replace(PLACEHOLDER, (whole, name: string, argument: string | undefined) => {
    const key = name.toLowerCase()
    // Something unknown stays visible, so a typo in a template is easy to find.
    return Object.hasOwn(PLACEHOLDERS, key) ? PLACEHOLDERS[key](data, argument ?? '') : whole
  })

function splitSections(template: string): { heading: string | null; body: string }[] {
  const sections: { heading: string | null; lines: string[] }[] = [{ heading: null, lines: [] }]
  for (const line of template.split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) sections.push({ heading: line, lines: [] })
    else sections.at(-1)!.lines.push(line)
  }
  return sections.map(({ heading, lines }) => ({ heading, body: lines.join('\n') }))
}

function reference({ paper, authors, venue }: ReportData): string {
  const { doi, arxivId, year } = paper
  const link = doi
    ? `<https://doi.org/${encodeURI(doi)}>`
    : arxivId
      ? `<https://arxiv.org/abs/${encodeURI(arxivId)}>`
      : ''
  const who = authors.length > 0 ? escapeMarkdown(authors.join(', ')) : ''
  const where = [venue && escapeMarkdown(venue), year].filter(Boolean).join(' ')
  const text = [who, where].filter(Boolean).join('. ')
  return [text && `${text}.`, link].filter(Boolean).join(' ')
}

function list({ clips }: ReportData, highlights: readonly Highlight[]): string {
  return highlights
    .map((highlight) => {
      const { reason, quoteExact, paraphrase, answer, page } = highlight
      const quote = escapeMarkdown(quoteExact.replace(/\s+/g, ' ').trim())
      const handwriting = clips
        .filter(({ highlightIds }) => highlightIds.includes(highlight.id))
        .map(({ transcription }) => transcription)
        .filter((text) => text.trim() !== '')
      const lines = [
        reason.trim() ? `**${indent(reason)}** (p. ${page})` : `Page ${page}`,
        paraphrase && `In my words: ${indent(paraphrase)}`,
        answer && `Answer: ${indent(answer)}`,
        ...handwriting.map((text) => `Handwritten: ${indent(text)}`),
        quote ? `> ${quote}` : '(area in the paper)'
      ].filter(Boolean)
      return `- ${lines.join('\n\n  ')}`
    })
    .join('\n\n')
}

/** Keeps every line inside its list item. */
const indent = (text: string): string => escapeMarkdown(text.trim()).replace(/\s*\n\s*/g, '  \n  ')

const isSame = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()
