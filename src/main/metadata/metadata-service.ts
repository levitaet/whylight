import type { Database } from 'better-sqlite3'
import type { LibraryFile, MetadataRecord, Paper } from '../../shared/entities'
import { parseIdentifier, type PaperIds } from '../../shared/identifiers'
import {
  BIB_FIELDS,
  type CandidateList,
  type FieldAlternative,
  type SourceId
} from '../../shared/metadata'
import type { CommandBus } from '../commands/command-bus'
import { applyMetadata } from '../commands/metadata-commands'
import { decodeRow, decodeRows } from '../db/row-codec'
import { RetryLaterError } from '../jobs/job-queue'
import type { LibraryFolder } from '../library/library-folder'
import type { PdfReader } from '../pdf/pdf-reader'
import {
  isPublicationOf,
  isSafeMatch,
  lookUpIds,
  recordsOfThisPaper,
  searchTitle,
  withoutRepeats,
  type Answers
} from './lookup'
import { SourceUnavailableError } from './http-client'
import type { LookupStatus } from './lookup-status'
import type { FetchedRecord, HeaderReader, MetadataSource } from './metadata-source'
import { isTitleIn, SAME_TITLE, titleScore } from './title-match'

interface MetadataDependencies {
  db: Database
  bus: CommandBus
  /**
   * Best first: they decide which of two equal matches is listed first. Asked each time, because
   * plug-ins come and go.
   */
  sources: () => readonly MetadataSource[]
  /** The last resort of the automatic lookup. */
  headerReader: HeaderReader
  reader: PdfReader
  folder: LibraryFolder
  status: LookupStatus
}

interface PrintedPaper {
  /** Null when the PDF isn't on this computer. */
  path: string | null
  title: string | null
  firstPage: string
}

const CANDIDATES_SHOWN = 6

/** Finds out what a paper is. docs/APP-FLOW.md shows the steps. */
export class MetadataService {
  /** Matches offered to the user, so picking one doesn't need the network again. */
  private readonly offered = new Map<string, FetchedRecord>()

  constructor(private readonly deps: MetadataDependencies) {}

  /** The automatic lookup. Applies only what is certainly this paper, and otherwise asks. */
  async lookUp(paperId: string): Promise<void> {
    const paper = this.findPaper(paperId)
    if (!paper || paper.deletedAt) return
    const printed = await this.readPrinted(paperId)

    const { records, unavailable } = await this.byIds(idsOf(paper))
    const certain = recordsOfThisPaper(records, printed.firstPage)
    if (certain.length > 0) return this.apply(paperId, await this.withPublication(certain))

    const title = paper.title ?? printed.title
    const search = title
      ? await searchTitle(this.deps.sources(), title)
      : { candidates: [], unavailable }
    const [best] = search.candidates
    if (best && isSafeMatch(best, printed.firstPage)) {
      return this.apply(paperId, await this.completed(best))
    }
    const hasCandidates = records.length > 0 || search.candidates.length > 0
    if (!hasCandidates) this.requireAnswers(search.unavailable)
    const read = await this.readHeader(printed)
    if (read) return this.apply(paperId, read)
    this.deps.status.set(paperId, hasCandidates ? 'needs_review' : 'not_found')
  }

  /** Tries again with what GROBID reads on the PDF, and otherwise trusts that itself. */
  private async readHeader({ path, firstPage }: PrintedPaper): Promise<FetchedRecord[] | null> {
    const header = path && (await this.askHeaderReader(path))
    if (!header) return null
    const { title, doi = null, arxivId = null } = header.record.values
    const { records } = await this.byIds({ doi, arxivId, arxivVersion: null })
    const certain = recordsOfThisPaper(records, firstPage)
    if (certain.length > 0) return [...certain, header]
    const [best] = (await searchTitle(this.deps.sources(), title!)).candidates
    if (best && isSafeMatch(best, firstPage)) return [...(await this.completed(best)), header]
    return isTitleIn(title!, firstPage) ? [header] : null
  }

  private async askHeaderReader(path: string): Promise<FetchedRecord | null> {
    try {
      return await this.deps.headerReader.read(path)
    } catch (error) {
      if (!(error instanceof SourceUnavailableError)) throw error
      // It only ever adds to the lookup, which is complete without it.
      console.warn(error.message)
      return null
    }
  }

  /** Matches for the user to choose from. */
  async search(paperId: string, query?: string): Promise<CandidateList> {
    const paper = this.findPaper(paperId)
    if (!paper) throw new Error('This paper no longer exists')
    const title = query?.trim() || paper.title || (await this.readPrinted(paperId)).title
    if (!title) return { query: '', candidates: [], unavailable: [] }

    const { candidates, unavailable } = await searchTitle(this.deps.sources(), title)
    // What the paper's own ids led to is worth showing even when the title is quite different.
    const byIds = query?.trim() ? [] : (await this.byIds(idsOf(paper))).records
    const others = byIds.map((found) => ({
      ...found,
      score: titleScore(title, found.record.values.title ?? '')
    }))
    const shown = withoutRepeats([...candidates, ...others]).slice(0, CANDIDATES_SHOWN)
    for (const { record, raw } of shown) {
      this.offered.set(offerKey(record.source, record.externalId), { record, raw })
    }
    return {
      query: title,
      candidates: shown.map(({ record, score }) => ({ record, score })),
      unavailable
    }
  }

  /** The user picked a match. */
  async choose(paperId: string, source: SourceId, externalId: string): Promise<void> {
    const chosen = this.offered.get(offerKey(source, externalId))
    if (!chosen) throw new Error('Search again: this match is out of date')
    this.apply(paperId, await this.completed(chosen), true)
  }

  /** The user typed a DOI or arXiv id. Returns false when no source knows it. */
  async useIdentifier(paperId: string, text: string): Promise<boolean> {
    const ids = parseIdentifier(text)
    if (!ids) throw new Error('This is not a DOI or an arXiv id')
    const { records, unavailable } = await this.byIds(ids)
    if (records.length > 0) this.apply(paperId, records, true)
    else if (this.isOffline(unavailable))
      throw new Error('The metadata sources could not be reached')
    return records.length > 0
  }

  /** What the sources said, wherever it differs from what the paper shows. */
  alternatives(paperId: string): FieldAlternative[] {
    const paper = this.findPaper(paperId)
    const rows = this.deps.db
      .prepare('SELECT * FROM metadata_records WHERE paper_id = ? AND deleted_at IS NULL')
      .all(paperId)
    return decodeRows<MetadataRecord>(rows).flatMap(({ source, raw }) => {
      const readers = [...this.deps.sources(), this.deps.headerReader]
      const record = readers.find(({ id }) => id === source)?.parse(raw)
      if (!record || !paper) return []
      return BIB_FIELDS.filter(
        (field) => record.values[field] != null && record.values[field] !== paper[field]
      ).map((field) => ({ field, source: record.source, value: String(record.values[field]) }))
    })
  }

  private async byIds(ids: PaperIds): Promise<Answers> {
    if (!ids.doi && !ids.arxivId) return { records: [], unavailable: [] }
    const answers = await lookUpIds(this.deps.sources(), ids)
    // Without an answer, searching by title would guess at something an id can settle later.
    if (answers.records.length === 0) this.requireAnswers(answers.unavailable)
    return answers
  }

  /** Papers found by their arXiv id were often published later, which not every source links. */
  private async withPublication(records: FetchedRecord[]): Promise<FetchedRecord[]> {
    if (records.some(({ record }) => record.values.doi)) return records
    const [{ record: preprint }] = records
    const { candidates } = await searchTitle(this.deps.sources(), preprint.values.title!)
    const published = candidates.find((candidate) => isPublicationOf(preprint, candidate))
    if (!published) return records
    // arXiv only knows the preprint, so asking it again would tell nothing new.
    const kept = records.filter(({ record }) => record.source === 'arxiv')
    const found = await this.completed(published, kept)
    // One record per source, and the published version says more.
    const answered = new Set(found.map(({ record }) => record.source))
    return [...found, ...records.filter(({ record }) => !answered.has(record.source))]
  }

  /** Adds what the other sources know about the same work. */
  private async completed(
    match: FetchedRecord,
    known: readonly FetchedRecord[] = []
  ): Promise<FetchedRecord[]> {
    const { title, doi = null, arxivId = null, arxivVersion = null } = match.record.values
    if (!doi && !arxivId) return [match]
    const answered = new Set([match, ...known].map(({ record }) => record.source))
    const unasked = this.deps.sources().filter(({ id }) => !answered.has(id))
    const { records } = await lookUpIds(unasked, { doi, arxivId, arxivVersion })
    const others = records.filter(
      ({ record }) => titleScore(title!, record.values.title ?? '') >= SAME_TITLE
    )
    return [match, ...others]
  }

  private apply(paperId: string, records: FetchedRecord[], replace = false): void {
    // If the user undoes this, the paper asks for a choice instead of being looked up again.
    this.deps.status.set(paperId, 'needs_review')
    this.deps.bus.execute(applyMetadata, { paperId, records, replace })
  }

  private requireAnswers(unavailable: readonly SourceId[]): void {
    if (this.isOffline(unavailable)) throw offlineError()
  }

  /** Single sources fail often (rate limits, bot checks), so only a majority counts. */
  private isOffline(unavailable: readonly SourceId[]): boolean {
    return unavailable.length > this.deps.sources().length / 2
  }

  private async readPrinted(paperId: string): Promise<PrintedPaper> {
    const { db, folder, reader } = this.deps
    const row = db
      .prepare(
        `SELECT * FROM files WHERE paper_id = ? AND kind = 'paper' AND deleted_at IS NULL
         ORDER BY is_primary DESC, created_at DESC`
      )
      .get(paperId)
    const file = row ? decodeRow<LibraryFile>(row) : null
    if (!file || !folder.has(file.fileName)) return { path: null, title: null, firstPage: '' }
    const path = folder.pathOf(file.fileName)
    const { titleGuess, pages } = await reader.analyze(path)
    return { path, title: titleGuess, firstPage: pages[0] ?? '' }
  }

  private findPaper(id: string): Paper | null {
    const row = this.deps.db.prepare('SELECT * FROM papers WHERE id = ?').get(id)
    return row ? decodeRow<Paper>(row) : null
  }
}

const idsOf = ({ doi, arxivId, arxivVersion }: Paper): PaperIds => ({ doi, arxivId, arxivVersion })
const offerKey = (source: SourceId, externalId: string): string => `${source} ${externalId}`
const offlineError = (): RetryLaterError =>
  new RetryLaterError('The metadata sources could not be reached')
