import type { Database } from 'better-sqlite3'
import { basename } from 'node:path'
import type { LibraryFile, Paper } from '../../shared/entities'
import type { AttachSummary, ImportOutcome, ImportProgress } from '../../shared/import'
import type { CommandBus } from '../commands/command-bus'
import { attachNotes, importPapers } from '../commands/file-commands'
import { displayTitle } from '../db/queries/papers'
import { decodeRow } from '../db/row-codec'
import type { PdfReader } from '../pdf/pdf-reader'
import { readCandidate, type PdfCandidate } from './candidate'
import { sha256Of, type LibraryFolder } from './library-folder'
import type { PageTextStore } from './page-text-store'
import type { PaperMatcher } from './paper-matcher'
import type { Relinker } from './relinker'

interface ImportDependencies {
  db: Database
  bus: CommandBus
  folder: LibraryFolder
  reader: PdfReader
  matcher: PaperMatcher
  relinker: Relinker
  pageTexts: PageTextStore
}

type Unnamed<T> = T extends unknown ? Omit<T, 'path' | 'fileName'> : never
type Decision = Unnamed<ImportOutcome> | { status: 'new'; candidate: PdfCandidate }

/** Brings PDFs into the library. docs/APP-FLOW.md shows the decisions as a diagram. */
export class ImportService {
  constructor(private readonly deps: ImportDependencies) {}

  async importFiles(
    paths: readonly string[],
    onProgress: (progress: ImportProgress) => void = () => {}
  ): Promise<ImportOutcome[]> {
    const outcomes: ImportOutcome[] = []
    const fresh: { index: number; candidate: PdfCandidate }[] = []
    const seenHashes = new Set<string>()

    for (const [index, path] of [...new Set(paths)].entries()) {
      const named = { path, fileName: basename(path) }
      let decision: Decision
      try {
        decision = await this.decide(path, seenHashes)
      } catch (error) {
        decision = { status: 'failed', message: describeFailure(error) }
      }
      if (decision.status === 'new') {
        fresh.push({ index, candidate: decision.candidate })
        // Filled in below, when the whole batch is saved as one command.
        outcomes.push({ ...named, status: 'failed', message: 'Not imported' })
      } else {
        outcomes.push({ ...named, ...decision })
      }
      onProgress({ done: index + 1, total: paths.length })
    }

    const paperIds = await this.addPapers(fresh.map(({ candidate }) => candidate))
    fresh.forEach(({ index }, position) => {
      const { path, fileName } = outcomes[index]
      outcomes[index] = { path, fileName, status: 'added', paperId: paperIds[position] }
    })
    return outcomes
  }

  /** The user said it's a different paper. */
  async importSeparately(path: string): Promise<string> {
    const [paperId] = await this.addPapers([await readCandidate(this.deps.reader, path)])
    return paperId
  }

  /** The user said it's another copy of this paper. */
  async attachTo(paperId: string, path: string): Promise<AttachSummary> {
    return this.deps.relinker.attach(paperId, await readCandidate(this.deps.reader, path))
  }

  /** Handwritten notes, such as a PDF exported from Goodnotes. */
  async attachNotes(paperId: string, path: string): Promise<LibraryFile> {
    const { bus, folder, matcher, pageTexts, reader } = this.deps
    const known = matcher.fileWithHash(await sha256Of(path))
    if (known) throw new Error('This PDF is already in your library')
    const { file, analysis } = await readCandidate(reader, path)
    const fileName = await folder.add(path, file.originalName, 'notes')
    const added = bus.execute(attachNotes, { paperId, file: { ...file, fileName } })
    pageTexts.save(added.id, analysis.pages)
    return added
  }

  private async decide(path: string, seenHashes: Set<string>): Promise<Decision> {
    const { matcher, reader, relinker } = this.deps
    const sha256 = await sha256Of(path)
    if (seenHashes.has(sha256)) return { status: 'already-here', paperId: null }
    seenHashes.add(sha256)
    const known = matcher.fileWithHash(sha256)
    if (known) return this.welcomeBack(known, path)

    const candidate = await readCandidate(reader, path)
    const matches = matcher.sameWork(candidate)
    const waiting = matches.filter(({ paperId }) => this.isWaitingForPdf(paperId))
    if (waiting.length === 1) {
      const { paperId } = waiting[0]
      return { status: 'attached', paperId, summary: await relinker.attach(paperId, candidate) }
    }
    if (matches.length > 0) {
      const { paperId } = matches[0]
      return { status: 'needs-decision', paperId, paperTitle: this.titleOf(paperId) }
    }
    return { status: 'new', candidate }
  }

  private async welcomeBack(file: LibraryFile, path: string): Promise<Decision> {
    const { paperId, fileName } = file
    const isMissing = !this.deps.folder.has(fileName)
    if (isMissing) await this.deps.folder.putBack(path, fileName)
    if (paperId && this.paper(paperId).deletedAt) return { status: 'in-trash', paperId }
    if (paperId && isMissing) return { status: 'reconnected', paperId }
    return { status: 'already-here', paperId }
  }

  private async addPapers(candidates: readonly PdfCandidate[]): Promise<string[]> {
    if (candidates.length === 0) return []
    const { bus, folder, pageTexts } = this.deps
    const papers = []
    for (const { path, file, ids } of candidates) {
      const fileName = await folder.add(path, file.originalName, 'paper')
      papers.push({ file: { ...file, fileName }, ids })
    }
    const added = bus.execute(importPapers, papers)
    added.forEach(({ fileId }, index) => pageTexts.save(fileId, candidates[index].analysis.pages))
    return added.map(({ paperId }) => paperId)
  }

  private isWaitingForPdf(paperId: string): boolean {
    const files = this.deps.db
      .prepare(
        `SELECT file_name FROM files WHERE paper_id = ? AND kind = 'paper' AND deleted_at IS NULL`
      )
      .pluck()
      .all(paperId) as string[]
    return !files.some((fileName) => this.deps.folder.has(fileName))
  }

  private titleOf(paperId: string): string {
    const fileName = this.deps.db
      .prepare('SELECT original_name FROM files WHERE paper_id = ? ORDER BY is_primary DESC')
      .pluck()
      .get(paperId) as string | undefined
    return displayTitle(this.paper(paperId).title, fileName)
  }

  private paper(id: string): Paper {
    return decodeRow<Paper>(this.deps.db.prepare('SELECT * FROM papers WHERE id = ?').get(id))
  }
}

function describeFailure(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'PasswordException') return 'This PDF is protected by a password.'
    if (/invalid pdf/i.test(error.message)) return 'This file is not a readable PDF.'
    return error.message
  }
  return String(error)
}
