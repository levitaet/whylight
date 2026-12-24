import type { PdfReader } from '../pdf/pdf-reader'
import type { LibraryFolder } from './library-folder'
import type { PageTextStore } from './page-text-store'

/** Fills in page text that should exist but doesn't, one PDF at a time. */
export class TextIndexer {
  private running: Promise<void> | null = null

  constructor(
    private readonly pageTexts: PageTextStore,
    private readonly folder: LibraryFolder,
    private readonly reader: PdfReader
  ) {}

  /** Safe to call at any time. Calls made while it runs share the same run. */
  run(): Promise<void> {
    this.running ??= this.indexMissing().finally(() => (this.running = null))
    return this.running
  }

  private async indexMissing(): Promise<void> {
    for (const { id, fileName } of this.pageTexts.missing()) {
      if (!this.folder.has(fileName)) continue
      try {
        const { pages } = await this.reader.analyze(this.folder.pathOf(fileName))
        this.pageTexts.save(id, pages)
      } catch (error) {
        console.error(`Could not index ${fileName}`, error)
      }
    }
  }
}
