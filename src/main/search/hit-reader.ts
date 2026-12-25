import type { Database } from 'better-sqlite3'
import type {
  HighlightHit,
  PageHit,
  SearchGroup,
  SearchHit,
  TextHit,
  TextPart
} from '../../shared/search'
import { PAPER_TITLE } from '../db/queries/papers'
import { bestPassage, excerptAround, opening, readMarks, toParts } from './excerpt'
import type { TextIndex } from './text-index'
import type { TextMatches } from './text-matches'

/** A paper in the results. */
export interface PaperMatch {
  paperId: string
  /** Whether the paper itself matches, and not only highlights in it. */
  isMatch: boolean
  highlightIds: string[]
}

interface Limits {
  highlights: number
  pages: number
}

interface PaperRow {
  id: string
  title: string
  year: number | null
  venue: string | null
}

interface HighlightRow {
  id: string
  kindId: string
  page: number
  title: string
  body: string
}

type MarkedDocs = ReturnType<TextIndex['markedDocs']>

const NO_LIMITS: Limits = { highlights: Infinity, pages: Infinity }

/** Turns matches into what the results page shows: titles, quotes and excerpts with marks. */
export class HitReader {
  constructor(
    private readonly db: Database,
    private readonly index: TextIndex
  ) {}

  read(
    papers: readonly PaperMatch[],
    matches: TextMatches | null,
    limits = NO_LIMITS
  ): SearchGroup[] {
    const ids = papers.map(({ paperId }) => paperId)
    const rows = this.papers(ids)
    const authors = this.authors(ids)
    const marked = matches ? this.index.markedDocs(matches.any, ids) : []
    const markedOf = new Map(marked.map((doc) => [doc.id, doc]))
    const docsOf = Map.groupBy(marked, ({ paperId }) => paperId)
    const highlights = this.highlights(
      papers.flatMap(({ highlightIds }) => highlightIds.slice(0, limits.highlights))
    )
    const pages = this.pages(papers, matches, limits.pages)

    return papers.map(({ paperId, isMatch, highlightIds }) => {
      const { title, year, venue } = rows.get(paperId)!
      const named = matches?.named.has(paperId) ? docsOf.get(paperId) : undefined
      const pageCount = isMatch ? (matches?.pages.get(paperId)?.length ?? 0) : 0
      const hits: SearchHit[] = [
        ...highlightIds
          .slice(0, limits.highlights)
          .map((id) => highlightHit({ ...highlights.get(id)!, ...markedOf.get(id) })),
        ...(isMatch && matches ? textHits(docsOf.get(paperId) ?? [], matches) : []),
        ...(pages.get(paperId) ?? [])
      ]
      return {
        paperId,
        title: markedTitle(named) ?? [{ text: title, isMatch: false }],
        authors: (authors.get(paperId) ?? []).map(({ id, name }) => {
          const match = named?.find((doc) => doc.id === id)
          return match ? toParts(readMarks(match.title)) : [{ text: name, isMatch: false }]
        }),
        venue,
        year,
        hits,
        moreHits:
          Math.max(0, highlightIds.length - limits.highlights) +
          Math.max(0, pageCount - limits.pages)
      }
    })
  }

  private papers(ids: readonly string[]): Map<string, PaperRow> {
    const rows = this.db
      .prepare(
        `SELECT p.id, ${PAPER_TITLE} AS title, p.year, coalesce(v.abbreviation, v.name) AS venue
         FROM papers p LEFT JOIN venues v ON v.id = p.venue_id
         WHERE p.id IN (SELECT value FROM json_each(?))`
      )
      .all(JSON.stringify(ids)) as PaperRow[]
    return new Map(rows.map((row) => [row.id, row]))
  }

  private authors(paperIds: readonly string[]): Map<string, { id: string; name: string }[]> {
    const rows = this.db
      .prepare(
        `SELECT id, paper_id AS paperId, printed_name AS name FROM paper_authors
         WHERE deleted_at IS NULL AND paper_id IN (SELECT value FROM json_each(?))
         ORDER BY position`
      )
      .all(JSON.stringify(paperIds)) as { id: string; paperId: string; name: string }[]
    return Map.groupBy(rows, ({ paperId }) => paperId)
  }

  private highlights(ids: readonly string[]): Map<string, HighlightRow> {
    const rows = this.db
      .prepare(
        `SELECT h.id, h.kind_id AS kindId, h.page, d.title, d.body FROM highlights h
         JOIN search_docs d ON d.entity_id = h.id AND d.entity_type = 'highlight'
         WHERE h.id IN (SELECT value FROM json_each(?))`
      )
      .all(JSON.stringify(ids)) as HighlightRow[]
    return new Map(rows.map((row) => [row.id, row]))
  }

  private pages(
    papers: readonly PaperMatch[],
    matches: TextMatches | null,
    limit: number
  ): Map<string, PageHit[]> {
    if (!matches) return new Map()
    const found = papers
      .filter(({ isMatch }) => isMatch)
      .flatMap(({ paperId }) => (matches.pages.get(paperId) ?? []).slice(0, limit))
    const marked = this.index.markedPages(
      matches.every,
      found.map(({ rowId }) => rowId)
    )
    const hits = found.flatMap(({ rowId, fileId, paperId, page, isHandwritten }) => {
      const text = readMarks(marked.get(rowId) ?? '')
      const range = bestPassage(text)
      if (!range) return []
      const excerpt = excerptAround(text, range)
      const hit: PageHit = {
        type: 'page',
        fileId,
        isHandwritten,
        passage: { page, ...range },
        excerpt
      }
      return [{ paperId, hit }]
    })
    return new Map(
      [...Map.groupBy(hits, ({ paperId }) => paperId)].map(([paperId, group]) => [
        paperId,
        group.map(({ hit }) => hit)
      ])
    )
  }
}

function highlightHit({ id, kindId, page, title, body }: HighlightRow): HighlightHit {
  return {
    type: 'highlight',
    id,
    kindId,
    page,
    quote: toParts(readMarks(title)),
    comment: excerpt(body)
  }
}

/** Notes and clips that match, and the abstract when that is where the words are. */
function textHits(docs: MarkedDocs, matches: TextMatches): TextHit[] {
  return docs.flatMap(({ type, id, title, body }): TextHit[] => {
    if (type === 'note' || type === 'clip') {
      if (!matches.docs.has(id)) return []
      return [{ type, id, excerpt: excerpt([title, body].filter(Boolean).join(': ')) }]
    }
    const isInAbstract =
      type === 'paper' &&
      matches.docs.has(id) &&
      readMarks(title).matches.length === 0 &&
      readMarks(body).matches.length > 0
    return isInAbstract ? [{ type: 'abstract', id, excerpt: excerpt(body) }] : []
  })
}

function markedTitle(docs: MarkedDocs | undefined): TextPart[] | null {
  const title = docs?.find(({ type }) => type === 'paper')?.title.trim()
  return title ? toParts(readMarks(title)) : null
}

function excerpt(marked: string): TextPart[] {
  const text = readMarks(marked.trim())
  const passage = bestPassage(text)
  if (passage) return excerptAround(text, passage)
  return text.text === '' ? [] : opening(text.text)
}
