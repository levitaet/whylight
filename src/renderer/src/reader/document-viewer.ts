import type { PDFDocumentLoadingTask, PDFDocumentProxy, PageViewport } from 'pdfjs-dist'
import type {
  EventBus,
  PDFFindController,
  PDFLinkService,
  PDFViewer
} from 'pdfjs-dist/web/pdf_viewer.mjs'
import type { PdfRect } from '../../../shared/entities'
import {
  TEXT_CONTENT_OPTIONS,
  type LetterWidths,
  type PageTextItem
} from '../../../shared/page-text'
import type { ReadingPosition } from '../../../shared/views'
import { alignText } from './align-text'
import { loadLetterWidths } from './letter-widths'
import { loadDocument, OPS, viewerModule } from './pdfjs'

/** What Whylight needs to know about a page that is on screen. */
export interface RenderedPage {
  number: number
  element: HTMLElement
  viewport: PageViewport
  /** One element per text item. */
  textDivs: HTMLElement[]
  items: PageTextItem[]
}

export interface FindResult {
  current: number
  total: number
}

export interface OutlineEntry {
  title: string
  destination: string | unknown[] | null
  children: OutlineEntry[]
}

export interface ViewerEvents {
  pageRendered(page: RenderedPage): void
  pageChanged(page: number): void
  positionChanged(position: ReadingPosition): void
  zoomChanged(scale: number): void
  found(result: FindResult): void
}

export interface PageColors {
  background: string
  foreground: string
}

interface ViewerOptions {
  container: HTMLDivElement
  events: ViewerEvents
  pageColors: PageColors | null
}

const PAGE_WIDTH = 'page-width'

/** Everything Whylight uses of pdf.js's viewer, behind one small interface. */
export class DocumentViewer {
  private readonly resizeObserver: ResizeObserver
  private loadingTask: PDFDocumentLoadingTask | null = null
  private document: PDFDocumentProxy | null = null
  private readonly textItems = new Map<number, PageTextItem[]>()
  private readonly letterWidths = new Map<number, Map<string, LetterWidths>>()

  private constructor(
    private readonly container: HTMLDivElement,
    private readonly bus: EventBus,
    private readonly links: PDFLinkService,
    private readonly viewer: PDFViewer,
    private readonly find: PDFFindController,
    private readonly abort: AbortController,
    private readonly events: ViewerEvents
  ) {
    this.resizeObserver = new ResizeObserver(() => this.fitAgain())
    this.resizeObserver.observe(container)
    this.listen()
  }

  static async create({ container, events, pageColors }: ViewerOptions): Promise<DocumentViewer> {
    const { EventBus, PDFFindController, PDFLinkService, PDFViewer } = await viewerModule
    const abort = new AbortController()
    const eventBus = new EventBus()
    const linkService = new PDFLinkService({ eventBus, externalLinkTarget: 2 })
    const findController = new PDFFindController({ eventBus, linkService })
    const viewer = new PDFViewer({
      container,
      eventBus,
      linkService,
      findController,
      removePageBorders: true,
      pageColors: pageColors ?? undefined,
      // Stops the viewer's own listeners. Supported, but missing from its types.
      ...{ abortSignal: abort.signal }
    })
    linkService.setViewer(viewer)
    return new DocumentViewer(
      container,
      eventBus,
      linkService,
      viewer,
      findController,
      abort,
      events
    )
  }

  /** Opens a PDF at a saved position, or at the top, as wide as the window. */
  async open(data: Uint8Array, position: ReadingPosition | null): Promise<void> {
    this.loadingTask = loadDocument(data)
    this.document = await this.loadingTask.promise
    const ready = new Promise<void>((resolve) =>
      this.bus.on('pagesinit', () => resolve(), { once: true })
    )
    this.viewer.setDocument(this.document)
    this.links.setDocument(this.document)
    await ready
    this.viewer.currentScaleValue = position?.scale ?? PAGE_WIDTH
    if (position) this.goToPosition(position.page, position.top)
  }

  get pageCount(): number {
    return this.viewer.pagesCount
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.pageCount) this.viewer.currentPageNumber = page
  }

  /** `top` is in PDF points from the bottom of the page. */
  goToPosition(page: number, top: number): void {
    this.viewer.scrollPageIntoView({
      pageNumber: page,
      destArray: [null, { name: 'XYZ' }, null, top, null]
    })
  }

  /** Scrolls so that a highlight sits comfortably below the top edge. */
  reveal(page: number, rect: PdfRect | undefined): void {
    const margin = this.container.clientHeight / 3 / this.viewer.currentScale
    if (rect) this.goToPosition(page, rect[3] + margin)
    else this.goToPage(page)
  }

  zoomIn(): void {
    this.viewer.increaseScale()
  }

  zoomOut(): void {
    this.viewer.decreaseScale()
  }

  fitWidth(): void {
    this.viewer.currentScaleValue = PAGE_WIDTH
  }

  search(query: string, { again = false, backwards = false } = {}): void {
    this.bus.dispatch('find', {
      source: this,
      type: again ? 'again' : '',
      query,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: backwards,
      matchDiacritics: false
    })
  }

  closeSearch(): void {
    this.bus.dispatch('findbarclose', { source: this })
    // Marking the matches replaced the text of their lines.
    for (const { number } of this.renderedPages()) this.alignPage(number)
  }

  async outline(): Promise<OutlineEntry[]> {
    type PdfOutline = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>
    const convert = (items: PdfOutline): OutlineEntry[] =>
      (items ?? []).map(({ title, dest, items: children }) => ({
        title,
        destination: dest,
        children: convert(children as PdfOutline)
      }))
    return convert((await this.document?.getOutline()) ?? [])
  }

  goToDestination(destination: string | unknown[]): void {
    void this.links.goToDestination(destination)
  }

  /** Pages that are currently drawn. */
  renderedPages(): RenderedPage[] {
    return Array.from({ length: this.pageCount }, (_, index) =>
      this.renderedPage(index + 1)
    ).filter((page) => page !== null)
  }

  destroy(): void {
    this.resizeObserver.disconnect()
    this.abort.abort()
    this.viewer.setDocument(null as never)
    this.find.setDocument(null as never)
    void this.loadingTask?.destroy()
  }

  private listen(): void {
    const { bus, events } = this
    bus.on('textlayerrendered', async ({ pageNumber }: { pageNumber: number }) => {
      await this.loadTextItems(pageNumber)
      const page = this.renderedPage(pageNumber)
      if (page) events.pageRendered(page)
      await this.loadLetterWidths(pageNumber)
      this.alignPage(pageNumber)
    })
    bus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) =>
      events.pageChanged(pageNumber)
    )
    bus.on('scalechanging', ({ scale }: { scale: number }) => events.zoomChanged(scale))
    bus.on('updateviewarea', ({ location }: { location: { pageNumber: number; top: number } }) =>
      events.positionChanged({
        page: location.pageNumber,
        top: location.top,
        scale: this.viewer.currentScaleValue
      })
    )
    const reportMatches = ({ matchesCount }: { matchesCount: FindResult }): void =>
      events.found(matchesCount)
    bus.on('updatefindmatchescount', reportMatches)
    bus.on('updatefindcontrolstate', reportMatches)
  }

  /** The same items main reads, so offsets mean the same on both sides. */
  private async loadTextItems(pageNumber: number): Promise<void> {
    if (this.textItems.has(pageNumber)) return
    const page = await this.document?.getPage(pageNumber)
    const content = await page?.getTextContent(TEXT_CONTENT_OPTIONS)
    this.textItems.set(pageNumber, content?.items.filter((item) => 'str' in item) ?? [])
  }

  private async loadLetterWidths(pageNumber: number): Promise<void> {
    if (this.letterWidths.has(pageNumber)) return
    const page = await this.document?.getPage(pageNumber)
    if (page) this.letterWidths.set(pageNumber, await loadLetterWidths(page, OPS))
  }

  private alignPage(pageNumber: number): void {
    const page = this.renderedPage(pageNumber)
    const widths = this.letterWidths.get(pageNumber)
    if (page && widths) alignText(page.textDivs, page.items, widths)
  }

  private renderedPage(number: number): RenderedPage | null {
    const view = this.viewer.getPageView(number - 1)
    const items = this.textItems.get(number)
    // The find highlighter is where the viewer keeps the elements of each text item.
    const textDivs = view?._textHighlighter?.textDivs
    if (!view?.div || !textDivs || !items) return null
    return { number, element: view.div, viewport: view.viewport, textDivs, items }
  }

  /** Keeps "fit width" fitting while panels open and the window resizes. */
  private fitAgain(): void {
    const scale = this.viewer.currentScaleValue
    if (this.pageCount > 0 && Number.isNaN(Number(scale))) this.viewer.currentScaleValue = scale
  }
}
