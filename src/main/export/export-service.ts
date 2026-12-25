import type { Database } from 'better-sqlite3'
import { readFile, writeFile } from 'node:fs/promises'
import type { LibraryFile, ReportTemplate } from '../../shared/entities'
import type { PluginExporter } from '../../shared/plugins'
import type { ReportOptions } from '../../shared/research'
import type { CommandBus } from '../commands/command-bus'
import { assignCitationKeys } from '../commands/research-commands'
import { listClips } from '../db/queries/clips'
import { listHighlightKinds, listHighlights } from '../db/queries/highlights'
import { getMatrix } from '../db/queries/matrix'
import { getPaperExtras } from '../db/queries/organize'
import { getPaper } from '../db/queries/papers'
import { decodeRow } from '../db/row-codec'
import type { LibraryFolder } from '../library/library-folder'
import type { PluginService } from '../plugins/plugin-service'
import type { SearchService } from '../search/search-service'
import { toBibtex } from './bibtex'
import { matrixToCsv } from './csv'
import { appendHighlightedPaper } from './highlighted-pdf'
import { markdownToPage } from './markdown'
import { toExportedPaper } from './exported-paper'
import { renderReport, type ReportData } from './report'

/** What a saved file is, for the "save as" window. */
export interface FileType {
  name: string
  extension: string
}

const MARKDOWN: FileType = { name: 'Markdown', extension: 'md' }
const PDF: FileType = { name: 'PDF', extension: 'pdf' }
const BIBTEX: FileType = { name: 'BibTeX', extension: 'bib' }
const CSV: FileType = { name: 'Spreadsheet (CSV)', extension: 'csv' }

interface ExportDependencies {
  db: Database
  bus: CommandBus
  folder: LibraryFolder
  search: SearchService
  /** Turns a web page into a PDF. */
  printPage: (html: string) => Promise<Uint8Array>
  /** Asks where to save. Null when the user cancels. */
  chooseTarget: (suggestedName: string, type: FileType) => Promise<string | null>
  plugins: Pick<PluginService, 'exporters' | 'export'>
}

/** Takes things out of Whylight. Each `save` resolves to the path, or null when cancelled. */
export class ExportService {
  constructor(private readonly deps: ExportDependencies) {}

  /** The report as a web page, to look at before saving. */
  previewReport(paperId: string, templateId: string): string {
    return markdownToPage(this.markdown(this.reportData(paperId), templateId))
  }

  async saveReport({
    paperId,
    templateId,
    format,
    includePaper
  }: ReportOptions): Promise<string | null> {
    const data = this.reportData(paperId)
    const markdown = this.markdown(data, templateId)
    const isPdf = format === 'pdf'
    const target = await this.deps.chooseTarget(data.title, isPdf ? PDF : MARKDOWN)
    if (!target) return null
    await writeFile(target, isPdf ? await this.reportPdf(data, markdown, includePaper) : markdown)
    return target
  }

  /** Papers without a citation key get one, which then stays the same. */
  bibtex(paperIds: readonly string[]): string {
    const { db, bus } = this.deps
    bus.execute(assignCitationKeys, { paperIds: [...paperIds] })
    return toBibtex(
      paperIds
        .map((id) => getPaper(db, id, () => false))
        .map(({ paper, title, authors, venue }) => ({
          paper: { ...paper, title },
          venue,
          authors: authors.map(({ printedName }) => printedName)
        }))
    )
  }

  async saveBibtex(paperIds: readonly string[], name: string): Promise<string | null> {
    const target = await this.deps.chooseTarget(name, BIBTEX)
    if (target) await writeFile(target, this.bibtex(paperIds))
    return target
  }

  /** Exports with a plug-in. */
  async saveWith(
    { pluginId, id }: Pick<PluginExporter, 'pluginId' | 'id'>,
    paperIds: readonly string[],
    name: string
  ): Promise<string | null> {
    const { plugins, chooseTarget } = this.deps
    const exporter = plugins
      .exporters()
      .find((other) => other.pluginId === pluginId && other.id === id)
    if (!exporter) throw new Error('The plug-in for this export is off')
    const text = await plugins.export(
      pluginId,
      id,
      paperIds.map((paperId) => toExportedPaper(this.reportData(paperId)))
    )
    const target = await chooseTarget(name, exporter)
    if (target) await writeFile(target, text)
    return target
  }

  async saveMatrix(matrixId: string): Promise<string | null> {
    const { db, search, chooseTarget } = this.deps
    const view = getMatrix(db, matrixId, (query) => search.paperIds(query))
    const target = await chooseTarget(view.matrix.name, CSV)
    if (target) await writeFile(target, matrixToCsv(view))
    return target
  }

  private async reportPdf(
    data: ReportData,
    markdown: string,
    includePaper: boolean
  ): Promise<Uint8Array> {
    const report = await this.deps.printPage(markdownToPage(markdown))
    if (!includePaper) return report
    const file = this.primaryFile(data.paper.id)
    if (!file || !this.deps.folder.has(file.fileName)) {
      throw new Error("This paper's PDF is missing, so it cannot be added to the report")
    }
    const paper = await readFile(this.deps.folder.pathOf(file.fileName))
    return appendHighlightedPaper(report, paper, data.highlights, data.kinds)
  }

  private markdown(data: ReportData, templateId: string): string {
    const row = this.deps.db.prepare('SELECT * FROM report_templates WHERE id = ?').get(templateId)
    if (!row) throw new Error('This template no longer exists')
    return renderReport(decodeRow<ReportTemplate>(row).body, data)
  }

  private reportData(paperId: string): ReportData {
    const { db } = this.deps
    const { paper, title, authors, venue, readThroughs } = getPaper(db, paperId, () => false)
    return {
      title,
      paper,
      authors: authors.map(({ printedName }) => printedName),
      venue: venue?.name ?? null,
      kinds: listHighlightKinds(db),
      highlights: listHighlights(db, paperId),
      readThroughs,
      notes: getPaperExtras(db, paperId).notes,
      clips: listClips(db, paperId)
    }
  }

  private primaryFile(paperId: string): LibraryFile | undefined {
    return getPaper(this.deps.db, paperId, () => false).files.find(
      ({ kind, isPrimary }) => kind === 'paper' && isPrimary
    )
  }
}
