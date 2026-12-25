import type { Database } from 'better-sqlite3'
import { basename } from 'node:path'
import type { ImportProgress } from '../../shared/import'
import type { ZoteroKinds, ZoteroPreview, ZoteroResult } from '../../shared/zotero'
import type { CommandBus } from '../commands/command-bus'
import { importZotero, type ZoteroHighlight, type ZoteroPaper } from '../commands/zotero-command'
import { describeFailure } from '../library/describe-failure'
import { readCandidate, type PdfCandidate } from '../library/candidate'
import type { LibraryFolder } from '../library/library-folder'
import type { PageTextStore } from '../library/page-text-store'
import type { PaperMatcher } from '../library/paper-matcher'
import type { PdfReader } from '../pdf/pdf-reader'
import { noteText } from './note-text'
import { placeAnnotations } from './place-annotations'
import { readZotero } from './read-zotero'
import type { ZoteroItem, ZoteroLibrary, ZoteroPdf } from './zotero-library'
import { citationKeyOf, isPaper, toRecord } from './zotero-record'

interface ZoteroDependencies {
  db: Database
  bus: CommandBus
  folder: LibraryFolder
  reader: PdfReader
  matcher: PaperMatcher
  pageTexts: PageTextStore
}

interface PreparedPaper {
  paper: ZoteroPaper
  /** Text of a PDF that is new to the library, kept for search. */
  pages: string[] | null
  leftOut: number
}

/** Zotero's colors in its own order, with the kind of highlight each one suggests. */
const KIND_OF_COLOR: Record<string, string> = {
  '#ffd400': 'kind-key-claim',
  '#ff6666': 'kind-disagree',
  '#5fb236': 'kind-method',
  '#2ea8e5': 'kind-definition',
  '#a28ae5': 'kind-question',
  '#e56eee': 'kind-idea',
  '#f19837': 'kind-limitation',
  '#aaaaaa': 'kind-cite-worthy'
}
const DEFAULT_KIND = 'kind-key-claim'

/** Brings over papers, collections, tags, notes and highlights. docs/ZOTERO.md lists the details. */
export class ZoteroImporter {
  constructor(private readonly deps: ZoteroDependencies) {}

  async preview(folder: string): Promise<ZoteroPreview> {
    const { items, collections } = await readZotero(folder)
    const papers = items.filter(isPaper)
    const annotations = papers.flatMap((item) => mainPdf(item)?.annotations ?? [])
    const marks = annotations.filter(({ type }) => type === 'highlight' || type === 'image')
    const colors = Map.groupBy(marks, ({ color }) => color)
    return {
      folder,
      papers: papers.length,
      withoutPdf: papers.filter((item) => !mainPdf(item)?.exists).length,
      collections: collections.length,
      notes: papers.flatMap(({ notes }) => notes).length + count(annotations, 'note'),
      highlights: marks.length,
      drawings: count(annotations, 'drawing'),
      colors: [...colors]
        .map(([color, { length }]) => ({
          color,
          count: length,
          kindId: KIND_OF_COLOR[color] ?? DEFAULT_KIND
        }))
        .sort((a, b) => b.count - a.count)
    }
  }

  async import(
    folder: string,
    kinds: ZoteroKinds,
    onProgress: (progress: ImportProgress) => void = () => {}
  ): Promise<ZoteroResult> {
    const library = await readZotero(folder)
    const items = library.items.filter(isPaper)
    const problems: ZoteroResult['problems'] = []
    const prepared: PreparedPaper[] = []
    for (const [index, item] of items.entries()) {
      try {
        prepared.push(await this.prepare(item, library, kinds))
      } catch (error) {
        const pdf = mainPdf(item)
        const title = item.fields.title ?? (pdf ? basename(pdf.path) : item.key)
        problems.push({ title, message: describeFailure(error) })
      }
      onProgress({ done: index + 1, total: items.length })
    }

    const { papers, highlights, asAreas } = this.deps.bus.execute(importZotero, {
      collections: collectionsOf(library),
      papers: prepared.map(({ paper }) => paper)
    })
    prepared.forEach(({ pages }, index) => {
      const { fileId } = papers[index]
      if (pages && fileId) this.deps.pageTexts.save(fileId, pages)
    })
    return {
      added: prepared.filter(({ paper }) => !paper.known).length,
      updated: prepared.filter(({ paper }) => paper.known).length,
      highlights,
      asAreas,
      leftOut: prepared.reduce((total, { leftOut }) => total + leftOut, 0),
      problems
    }
  }

  private async prepare(
    item: ZoteroItem,
    { collections }: ZoteroLibrary,
    kinds: ZoteroKinds
  ): Promise<PreparedPaper> {
    const { reader, folder } = this.deps
    const pdf = mainPdf(item)
    const candidate = pdf?.exists ? await readCandidate(reader, pdf.path) : null
    const record = toRecord(item)
    const { doi = null, arxivId = null } = record.values
    // What Zotero says about the paper is more reliable than an id found somewhere in the PDF.
    const ids = doi || arxivId || !candidate ? { doi, arxivId, arxivVersion: null } : candidate.ids

    const known = this.findKnown(candidate, ids)
    const isSamePdf = !known || known.fileId !== null
    const annotations = pdf?.annotations ?? []
    const highlights =
      candidate && isSamePdf ? await this.highlightsOf(candidate, annotations, kinds) : []
    const isNew = candidate && !known
    return {
      paper: {
        known,
        file: isNew
          ? {
              ...candidate.file,
              fileName: await folder.add(candidate.path, candidate.file.originalName, 'paper')
            }
          : null,
        ids,
        record,
        citationKey: citationKeyOf(item),
        tags: item.tags,
        collections: item.collectionIds
          .map((id) => collections.findIndex((collection) => collection.id === id))
          .filter((position) => position >= 0),
        notes: [...item.notes.map(noteText), ...annotations.flatMap(asNote)].filter(Boolean),
        highlights
      },
      pages: isNew ? candidate.analysis.pages : null,
      leftOut: isSamePdf ? 0 : annotations.filter(({ type }) => type === 'highlight').length
    }
  }

  private findKnown(candidate: PdfCandidate | null, ids: ZoteroPaper['ids']): ZoteroPaper['known'] {
    const { matcher } = this.deps
    const sameFile = candidate && matcher.fileWithHash(candidate.file.sha256)
    if (sameFile?.paperId) {
      if (this.isInTrash(sameFile.paperId)) throw new Error('This paper is in the trash.')
      return { paperId: sameFile.paperId, fileId: sameFile.id }
    }
    const [match] = matcher.sameWork({ fingerprint: candidate?.file.fingerprint ?? null, ids })
    return match ? { paperId: match.paperId, fileId: null } : null
  }

  private isInTrash(paperId: string): boolean {
    const paper = this.deps.db.prepare('SELECT deleted_at FROM papers WHERE id = ?')
    return paper.pluck().get(paperId) !== null
  }

  private async highlightsOf(
    { path, analysis }: PdfCandidate,
    annotations: ZoteroPdf['annotations'],
    kinds: ZoteroKinds
  ): Promise<ZoteroHighlight[]> {
    const marks = annotations.filter(({ type }) => type === 'highlight' || type === 'image')
    const placed = await placeAnnotations(this.deps.reader, path, analysis.pages, marks)
    return placed.map(({ annotation, type, placement }) => ({
      ...placement,
      type,
      kindId: kinds[annotation.color] ?? KIND_OF_COLOR[annotation.color] ?? DEFAULT_KIND,
      reason: annotation.comment,
      transcription: type === 'area' && annotation.text !== '' ? annotation.text : null,
      tags: annotation.tags
    }))
  }
}

/** Zotero can keep several PDFs with a paper. The one that was worked on counts. */
const mainPdf = ({ pdfs }: ZoteroItem): ZoteroPdf | null =>
  pdfs.toSorted(
    (a, b) => Number(b.exists) - Number(a.exists) || b.annotations.length - a.annotations.length
  )[0] ?? null

const count = (annotations: ZoteroPdf['annotations'], wanted: string): number =>
  annotations.filter(({ type }) => type === wanted).length

const asNote = ({ type, page, comment, text }: ZoteroPdf['annotations'][number]): string[] =>
  type === 'note' && (comment || text) ? [`Page ${page}: ${comment || text}`] : []

const collectionsOf = ({ collections }: ZoteroLibrary): { name: string; parent: number | null }[] =>
  collections.map(({ name, parentId }) => ({
    name,
    parent: parentId === null ? null : collections.findIndex(({ id }) => id === parentId)
  }))
