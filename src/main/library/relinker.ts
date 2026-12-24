import type { Database } from 'better-sqlite3'
import type { AttachSummary } from '../../shared/import'
import type { Highlight, LibraryFile, PageAnchor, PdfRect } from '../../shared/entities'
import type { CommandBus } from '../commands/command-bus'
import { attachFile, switchFile, type HighlightMove } from '../commands/file-commands'
import { decodeRow, decodeRows } from '../db/row-codec'
import type { PdfReader } from '../pdf/pdf-reader'
import type { PdfCandidate } from './candidate'
import type { LibraryFolder } from './library-folder'
import { QuoteLocator, type TextRange } from './locate-quote'
import type { PageTextStore } from './page-text-store'

/** Small differences come from measuring, not from a new layout. */
const SAME_PLACE_POINTS = 6

/** Moves a paper's highlights onto another copy of its PDF. */
export class Relinker {
  constructor(
    private readonly db: Database,
    private readonly bus: CommandBus,
    private readonly folder: LibraryFolder,
    private readonly reader: PdfReader,
    private readonly pageTexts: PageTextStore
  ) {}

  /** Adds a new copy to a paper and makes it the one that opens. */
  async attach(paperId: string, candidate: PdfCandidate): Promise<AttachSummary> {
    const { path, file, analysis } = candidate
    const moves = await this.planMoves(paperId, path, analysis.pages)
    const fileName = await this.folder.add(path, file.originalName, 'paper')
    const added = this.bus.execute(attachFile, { paperId, file: { ...file, fileName }, moves })
    this.pageTexts.save(added.id, analysis.pages)
    return summarize(moves)
  }

  /** Goes back to a copy the paper already has. */
  async switchTo(fileId: string): Promise<AttachSummary> {
    const file = decodeRow<LibraryFile>(
      this.db.prepare('SELECT * FROM files WHERE id = ?').get(fileId)
    )
    if (!file.paperId) throw new Error('This PDF is not attached to a paper')
    const path = this.folder.pathOf(file.fileName)
    const { pages } = await this.reader.analyze(path)
    const moves = await this.planMoves(file.paperId, path, pages)
    this.bus.execute(switchFile, { paperId: file.paperId, fileId, moves })
    return summarize(moves)
  }

  private async planMoves(
    paperId: string,
    path: string,
    pages: readonly string[]
  ): Promise<HighlightMove[]> {
    // Deleted highlights move too, so restoring one from the trash still works.
    const highlights = decodeRows<Highlight>(
      this.db.prepare('SELECT * FROM highlights WHERE paper_id = ?').all(paperId)
    )
    const locator = new QuoteLocator(pages)
    const moves: HighlightMove[] = []
    for (const highlight of highlights) {
      moves.push(
        highlight.type === 'area'
          ? moveArea(highlight, pages.length)
          : await this.moveText(highlight, locator, path, pages)
      )
    }
    return moves
  }

  private async moveText(
    highlight: Highlight,
    locator: QuoteLocator,
    path: string,
    pages: readonly string[]
  ): Promise<HighlightMove> {
    const { id } = highlight
    const samePosition =
      highlight.anchorState !== 'orphan' &&
      quoteAt(highlight.anchors, pages) === highlight.quoteExact
    const ranges: TextRange[] | undefined = samePosition
      ? highlight.anchors.map(({ page, start, end }) => ({ page, start, end }))
      : locator.locate(highlight, highlight.page)?.ranges
    if (!ranges) return { id, state: 'orphan' }

    const anchors = await this.reader.measure(path, ranges)
    // Nothing moved: keep the boxes measured from the real selection.
    if (samePosition && sameGeometry(anchors, highlight.anchors)) return { id, state: 'attached' }
    return { id, state: samePosition ? 'attached' : 'moved', anchors }
  }
}

/** An area has no quote to look for, so it stays put and is flagged for a check. */
function moveArea({ id, page }: Highlight, pageCount: number): HighlightMove {
  return { id, state: page <= pageCount ? 'moved' : 'orphan' }
}

function quoteAt(anchors: readonly PageAnchor[], pages: readonly string[]): string {
  return anchors.map(({ page, start, end }) => pages[page - 1]?.slice(start, end)).join('\n')
}

function sameGeometry(measured: readonly PageAnchor[], saved: readonly PageAnchor[]): boolean {
  return measured.every((anchor, index) => {
    const before = boundsOf(saved[index].rects)
    return boundsOf(anchor.rects).every(
      (value, side) => Math.abs(value - before[side]) <= SAME_PLACE_POINTS
    )
  })
}

function boundsOf(rects: readonly PdfRect[]): PdfRect {
  return [
    Math.min(...rects.map((rect) => rect[0])),
    Math.min(...rects.map((rect) => rect[1])),
    Math.max(...rects.map((rect) => rect[2])),
    Math.max(...rects.map((rect) => rect[3]))
  ]
}

function summarize(moves: readonly HighlightMove[]): AttachSummary {
  const count = (state: HighlightMove['state']): number =>
    moves.filter((move) => move.state === state).length
  return { attached: count('attached'), moved: count('moved'), orphaned: count('orphan') }
}
