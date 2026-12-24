import { readFile } from 'node:fs/promises'
import { getDocument, VerbosityLevel, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PageAnchor } from '../../shared/entities'
import {
  buildPageText,
  measureRange,
  TEXT_CONTENT_OPTIONS,
  type PageTextItem
} from '../../shared/page-text'
import type { PdfAnalysis, PdfReader, TextSpan } from './pdf-reader'
import { guessTitle } from './title'

type PdfDocument = Awaited<ReturnType<typeof getDocument>['promise']>

/** `cMapFolder` holds pdf.js's character maps, needed for some Asian fonts. Ends with a slash. */
export class PdfjsReader implements PdfReader {
  constructor(private readonly cMapFolder: string) {}

  analyze(path: string): Promise<PdfAnalysis> {
    return this.withDocument(path, async (document) => {
      const pages: string[] = []
      let titleGuess: string | null = null
      for (let number = 1; number <= document.numPages; number++) {
        const page = await document.getPage(number)
        const items = await textItems(page)
        pages.push(buildPageText(items).text)
        if (number === 1) titleGuess = guessTitle(items, page.view[3])
        page.cleanup()
      }
      return { pageCount: document.numPages, pages, info: await infoTexts(document), titleGuess }
    })
  }

  measure(path: string, spans: TextSpan[]): Promise<PageAnchor[]> {
    return this.withDocument(path, async (document) => {
      const itemsByPage = new Map<number, PageTextItem[]>()
      const anchors: PageAnchor[] = []
      for (const span of spans) {
        const items =
          itemsByPage.get(span.page) ?? (await textItems(await document.getPage(span.page)))
        itemsByPage.set(span.page, items)
        anchors.push({ ...span, rects: measureRange(items, span.start, span.end) })
      }
      return anchors
    })
  }

  private async withDocument<T>(
    path: string,
    read: (document: PdfDocument) => Promise<T>
  ): Promise<T> {
    const task = getDocument({
      data: new Uint8Array(await readFile(path)),
      cMapUrl: this.cMapFolder,
      cMapPacked: true,
      useSystemFonts: false,
      verbosity: VerbosityLevel.ERRORS
    })
    try {
      return await read(await task.promise)
    } finally {
      await task.destroy()
    }
  }
}

async function textItems(page: PDFPageProxy): Promise<PageTextItem[]> {
  const { items } = await page.getTextContent(TEXT_CONTENT_OPTIONS)
  return items.filter((item) => 'str' in item)
}

async function infoTexts(document: PdfDocument): Promise<string[]> {
  const { info } = await document.getMetadata()
  const fields = info as Record<string, unknown>
  return ['Title', 'Subject', 'Keywords']
    .map((name) => fields[name])
    .filter((value): value is string => typeof value === 'string' && value.trim() !== '')
}
