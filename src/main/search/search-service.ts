import type { Database } from 'better-sqlite3'
import type {
  NotesFile,
  SearchGroup,
  SearchHit,
  SearchQuery,
  SearchResults
} from '../../shared/search'
import { PAPER_TITLE } from '../db/queries/papers'
import { FacetFilter, type Item } from './facet-filter'
import { HitReader, type PaperMatch } from './hit-reader'
import { TextIndex } from './text-index'
import { TextMatches } from './text-matches'
import { parseTerms } from './text-query'
import { Vocabulary } from './vocabulary'

const DEFAULT_LIMIT = 40
/** With this many or fewer, the search may have missed something. */
const FEW_PAPERS = 2
/** Enough to recognize a paper by. The rest is one click away. */
const HITS_PER_PAPER = { highlights: 5, pages: 2 }

interface Selection {
  papers: PaperMatch[]
  matches: TextMatches | null
  filter: FacetFilter
  candidates: Item[]
}

/** Finds highlights, notes, papers and pages by their words and by how they are organized. */
export class SearchService {
  private readonly index: TextIndex
  private readonly vocabulary: Vocabulary
  private readonly hits: HitReader

  constructor(private readonly db: Database) {
    this.index = new TextIndex(db)
    this.vocabulary = new Vocabulary(db)
    this.hits = new HitReader(db, this.index)
  }

  search(query: SearchQuery, limit = DEFAULT_LIMIT): SearchResults {
    const { papers, matches, filter, candidates } = this.select(query)
    return {
      groups: this.hits.read(papers.slice(0, limit), matches, HITS_PER_PAPER),
      paperCount: papers.length,
      highlightCount: papers.reduce((sum, { highlightIds }) => sum + highlightIds.length, 0),
      facets: filter.count(candidates),
      corrections: matches?.query.corrections ?? [],
      notesToCheck: matches && papers.length <= FEW_PAPERS ? this.notesFiles() : []
    }
  }

  /** All papers that match, for comparisons that follow a saved search. */
  paperIds(query: SearchQuery): string[] {
    return this.select(query).papers.map(({ paperId }) => paperId)
  }

  /** Every hit in one paper. */
  hitsOf(query: SearchQuery, paperId: string): SearchHit[] {
    const { papers, matches } = this.select(query)
    const paper = papers.filter((match) => match.paperId === paperId)
    const [group]: (SearchGroup | undefined)[] = this.hits.read(paper, matches)
    return group?.hits ?? []
  }

  /** Any highlight among the results, to come across something forgotten. */
  random(query: SearchQuery): { paperId: string; highlightId: string } | null {
    const all = this.select(query).papers.flatMap(({ paperId, highlightIds }) =>
      highlightIds.map((highlightId) => ({ paperId, highlightId }))
    )
    return all[Math.floor(Math.random() * all.length)] ?? null
  }

  private notesFiles(): NotesFile[] {
    return this.db
      .prepare(
        `SELECT f.id AS fileId, f.original_name AS name, ${PAPER_TITLE} AS paperTitle
         FROM files f JOIN papers p ON p.id = f.paper_id AND p.deleted_at IS NULL
         WHERE f.kind = 'notes' AND f.deleted_at IS NULL ORDER BY f.created_at DESC`
      )
      .all() as NotesFile[]
  }

  private select({ text, filters }: SearchQuery): Selection {
    const hasText = parseTerms(text).length > 0
    const matches = hasText ? new TextMatches(this.index, text, this.vocabulary) : null
    const filter = new FacetFilter(this.db, filters)
    const candidates = this.candidates(matches)
    const papers = [...Map.groupBy(filter.matching(candidates), ({ paperId }) => paperId)].map(
      ([paperId, items]) => toPaperMatch(paperId, items, matches)
    )
    if (matches) papers.sort((a, b) => matches.compare(a.paperId, b.paperId))
    return { papers, matches, filter, candidates }
  }

  /** What the text allows. Without text, that is the whole library, latest first. */
  private candidates(matches: TextMatches | null): Item[] {
    const rows = this.db
      .prepare(
        `SELECT p.id AS paperId, h.id AS highlightId FROM papers p
         LEFT JOIN highlights h ON h.paper_id = p.id AND h.deleted_at IS NULL
         WHERE p.deleted_at IS NULL
         ORDER BY max(p.created_at, coalesce(
           (SELECT max(created_at) FROM highlights WHERE paper_id = p.id AND deleted_at IS NULL), '')
         ) DESC, p.id, h.page, h.sort_offset`
      )
      .all() as Item[]
    const highlights = rows.filter(
      ({ paperId, highlightId }) =>
        highlightId !== null &&
        // Filtering by kind after typing a title should show that paper's highlights.
        (!matches || matches.docs.has(highlightId) || matches.named.has(paperId))
    )
    const papers = [...new Set(rows.map(({ paperId }) => paperId))]
      .filter((paperId) => !matches || matches.matchesPaper(paperId))
      .map((paperId) => ({ paperId, highlightId: null }))
    // Without text the order of the rows is the order of the results.
    return [...papers, ...highlights]
  }
}

function toPaperMatch(
  paperId: string,
  items: readonly Item[],
  matches: TextMatches | null
): PaperMatch {
  const isMatch = items.some(({ highlightId }) => highlightId === null)
  const highlightIds = items.flatMap(({ highlightId }) => highlightId ?? [])
  return {
    paperId,
    isMatch,
    // A title that matches shouldn't bring every highlight along, unless a filter asks for them.
    highlightIds:
      matches && isMatch ? highlightIds.filter((id) => matches.docs.has(id)) : highlightIds
  }
}
