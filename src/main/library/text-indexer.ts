import type { PdfReader } from '../pdf/pdf-reader'
import type { LibraryFolder } from './library-folder'
import type { PageTextStore } from './page-text-store'

/** Extracts the text of PDFs that came in without it: after a restore, or after redoing an import. */
export class TextIndexer {
  constructor(
    private readonly pageTexts: PageTextStore,
    private readonly folder: LibraryFolder,
    private readonly reader: PdfReader
  ) {}

  async index(fileId: string): Promise<void> {
    const file = this.findMissing(fileId)
    if (!file) return
    const { pages } = await this.reader.analyze(this.folder.pathOf(file.fileName))
    // Undo may have removed the file in the meantime.
    if (this.findMissing(fileId)) this.pageTexts.save(fileId, pages)
  }

  private findMissing(fileId: string): { fileName: string } | undefined {
    return this.pageTexts.missing().find(({ id }) => id === fileId)
  }
}
