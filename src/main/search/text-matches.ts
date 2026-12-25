import { buildTextQuery, type SpellingHelp, type TextQuery } from './text-query'
import type { DocMatch, PageMatch, TextIndex } from './text-index'

/** Lower is better: what a paper is called, then what you wrote about it, then its own text. */
export interface Relevance {
  tier: 0 | 1 | 2
  rank: number
}

/** Everything that matches the typed text, before any filter. */
export class TextMatches {
  /** Papers whose title, authors or abstract together contain every word. */
  readonly named: Set<string>
  readonly docs: Map<string, DocMatch>
  /** Matching pages per paper, best first. */
  readonly pages: Map<string, PageMatch[]>
  readonly query: TextQuery
  private readonly relevance = new Map<string, Relevance>()

  constructor(index: TextIndex, text: string, spelling: SpellingHelp) {
    this.query = buildTextQuery(text, spelling)
    const docs = index.docs(this.every)
    this.docs = new Map(docs.map((doc) => [doc.id, doc]))
    this.pages = Map.groupBy(
      index.pages(this.every).toSorted((a, b) => a.rank - b.rank),
      ({ paperId }) => paperId
    )
    // "He residual" has one word in the authors and one in the title, so words are looked up alone.
    const perTerm = this.query.terms.map((term) => index.docs(term).filter(isAboutPaper))
    const papersPerTerm = perTerm.map((matches) => new Set(matches.map(({ paperId }) => paperId)))
    this.named = papersPerTerm.reduce((common, papers) => common.intersection(papers))

    for (const { paperId, rank } of perTerm.flat()) {
      if (this.named.has(paperId)) this.rate(paperId, { tier: 0, rank })
    }
    for (const doc of docs) {
      if (!isAboutPaper(doc)) this.rate(doc.paperId, { tier: 1, rank: doc.rank })
    }
    for (const [paperId, [best]] of this.pages) this.rate(paperId, { tier: 2, rank: best.rank })
  }

  get every(): string {
    return this.query.terms.join(' AND ')
  }

  get any(): string {
    return this.query.terms.join(' OR ')
  }

  /** Whether something other than a highlight matches. */
  matchesPaper(paperId: string): boolean {
    return this.named.has(paperId) || this.pages.has(paperId) || this.writtenPapers.has(paperId)
  }

  compare(a: string, b: string): number {
    const [first, second] = [this.relevance.get(a), this.relevance.get(b)]
    if (!first || !second) return Number(!first) - Number(!second)
    return first.tier - second.tier || first.rank - second.rank
  }

  /** Papers with a matching note or clip. */
  private get writtenPapers(): Set<string> {
    return (this.written ??= new Set(
      [...this.docs.values()]
        .filter(({ type }) => type === 'note' || type === 'clip')
        .map(({ paperId }) => paperId)
    ))
  }
  private written: Set<string> | undefined

  private rate(paperId: string, found: Relevance): void {
    const best = this.relevance.get(paperId)
    const isBetter =
      !best || found.tier < best.tier || (found.tier === best.tier && found.rank < best.rank)
    if (isBetter) this.relevance.set(paperId, found)
  }
}

const isAboutPaper = ({ type }: DocMatch): boolean => type === 'paper' || type === 'author'
