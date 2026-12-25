import type { Clip, CustomField, CustomFieldValue, LinkEndType, Matrix } from './entities'
import type { ItemReference } from './views'

/** Shapes of the research tools: links, the comparison matrix, reports and handwritten clips. */

export interface LinkEnd {
  type: LinkEndType
  id: string
}

/** Answers to questions are links of this type, so it always exists. */
export const ANSWERS_LINK_TYPE = 'link-answers'

/** A link as seen from one of its ends. */
export interface LinkView {
  id: string
  typeId: string
  /** Reads from here to there, such as "extends" or "is extended by". */
  label: string
  note: string | null
  here: ItemReference
  there: ItemReference
}

export interface GraphNode {
  id: string
  title: string
}

/** Links between two papers, or between highlights in them. */
export interface GraphEdge {
  id: string
  from: string
  to: string
  label: string
}

export interface PaperGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export const PAPER_COLUMNS = {
  authors: 'Authors',
  year: 'Year',
  venue: 'Venue',
  status: 'Reading status',
  takeaway: 'Takeaway',
  abstract: 'Abstract',
  keywords: 'Keywords',
  citations: 'Citations',
  highlights: 'Highlights',
  openQuestions: 'Open questions',
  doi: 'DOI'
} as const

export type PaperColumnId = keyof typeof PAPER_COLUMNS

export interface MatrixColumnView {
  key: string
  label: string
  /** Set for the user's own fields, whose cells can be edited. */
  field: CustomField | null
}

export interface MatrixCell {
  value: CustomFieldValue | null
  /** The highlight that backs the value up. */
  highlight: { id: string; page: number } | null
}

export interface MatrixView {
  matrix: Matrix
  columns: MatrixColumnView[]
  /** Cells are in the order of the columns. */
  rows: { paperId: string; title: string; cells: MatrixCell[] }[]
}

export type ReportFormat = 'markdown' | 'pdf'

export interface ReportOptions {
  paperId: string
  templateId: string
  format: ReportFormat
  /** Adds the paper itself, with the highlights drawn in. Only for PDF. */
  includePaper: boolean
}

export interface ClipView extends Clip {
  /** Highlights it is attached to. */
  highlightIds: string[]
  isInExtraNotes: boolean
}
