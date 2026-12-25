import type { Database } from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { onTestFinished } from 'vitest'
import type { CommandBus } from '../../src/main/commands/command-bus'
import { runByName } from '../../src/main/commands/registry'
import { ImportService } from '../../src/main/library/import-service'
import { LibraryFolder } from '../../src/main/library/library-folder'
import { QuoteLocator } from '../../src/main/library/locate-quote'
import { PageTextStore } from '../../src/main/library/page-text-store'
import { PaperMatcher } from '../../src/main/library/paper-matcher'
import { Relinker } from '../../src/main/library/relinker'
import { decodeRow } from '../../src/main/db/row-codec'
import type { CommandInput, CommandName, CommandResult } from '../../src/shared/commands'
import type { Highlight, LibraryFile, UserRows, UserTable } from '../../src/shared/entities'
import { createTestLibrary } from './database'
import { createPdfReader, fixture } from './pdf'

export interface LibraryHarness {
  db: Database
  bus: CommandBus
  folder: LibraryFolder
  importer: ImportService
  relinker: Relinker
  pageTexts: PageTextStore
  run<N extends CommandName>(name: N, input: CommandInput<N>): CommandResult<N>
  row<T extends UserTable>(table: T, id: string): UserRows[T]
  importFixture(name: string): Promise<{ paperId: string; file: LibraryFile }>
  highlight(paperId: string, words: string, kindId?: string): Promise<Highlight>
}

/** A folder that disappears when the test ends. */
export function temporaryFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'whylight-test-'))
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

/** A library with real files, for tests that import PDFs. */
export function createLibrary(root = temporaryFolder(), start?: string): LibraryHarness {
  const { db, bus } = createTestLibrary(start)
  const reader = createPdfReader()
  const folder = new LibraryFolder(() => root)
  const pageTexts = new PageTextStore(db)
  const relinker = new Relinker(db, bus, folder, reader, pageTexts)
  const matcher = new PaperMatcher(db)
  const importer = new ImportService({ db, bus, folder, reader, matcher, relinker, pageTexts })

  const row: LibraryHarness['row'] = (table, id) =>
    decodeRow(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id))

  const primaryFile = (paperId: string): LibraryFile =>
    decodeRow(
      db
        .prepare('SELECT * FROM files WHERE paper_id = ? AND is_primary = 1 AND deleted_at IS NULL')
        .get(paperId)
    )

  return {
    db,
    bus,
    folder,
    importer,
    relinker,
    pageTexts,
    row,
    run: (name, input) => runByName(bus, name, input),
    async importFixture(name) {
      const [outcome] = await importer.importFiles([fixture(name)])
      if (outcome.status !== 'added') throw new Error(`${name}: ${outcome.status}`)
      return { paperId: outcome.paperId, file: primaryFile(outcome.paperId) }
    },
    async highlight(paperId, words, kindId = 'kind-key-claim') {
      const file = primaryFile(paperId)
      const path = folder.pathOf(file.fileName)
      const { pages } = await reader.analyze(path)
      const quote = { quoteExact: words, quotePrefix: '', quoteSuffix: '' }
      const ranges = new QuoteLocator(pages).locate(quote, 1)?.ranges
      if (!ranges) throw new Error(`"${words}" is not in ${file.originalName}`)
      const anchors = await reader.measure(path, ranges)
      const [first] = anchors
      const last = anchors.at(-1)!
      return runByName(bus, 'highlight.create', {
        fileId: file.id,
        kindId,
        type: 'text',
        anchors,
        quoteExact: anchors
          .map(({ page, start, end }) => pages[page - 1].slice(start, end))
          .join('\n'),
        quotePrefix: pages[first.page - 1].slice(Math.max(0, first.start - 32), first.start),
        quoteSuffix: pages[last.page - 1].slice(last.end, last.end + 32),
        reason: `Because of "${words}"`
      })
    }
  }
}
