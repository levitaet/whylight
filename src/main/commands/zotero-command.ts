import type { CommandInput } from '../../shared/commands'
import type { SourceRecord } from '../../shared/metadata'
import type { PaperIds } from '../../shared/identifiers'
import { plural } from '../../shared/text'
import type { Command, CommandContext, ReadDatabase } from './command'
import { importPapers } from './file-commands'
import { createHighlight } from './highlight-commands'
import { setMembers } from './membership'
import { applyMetadata } from './metadata-commands'
import { createCollection, setTag } from './organize-commands'
import { isKeyTaken } from './research-commands'
import type { NewRow } from './row-writer'
import { createNote } from './writing-commands'

export interface ZoteroHighlight extends Omit<CommandInput<'highlight.create'>, 'fileId'> {
  /** The words, when they aren't in the text of the PDF. */
  transcription: string | null
  tags: string[]
}

export interface ZoteroPaper {
  /** A paper that is in the library already, and its copy of the same PDF. */
  known: { paperId: string; fileId: string | null } | null
  /** Null when Zotero has no PDF. */
  file: NewRow<'files'> | null
  ids: PaperIds
  record: SourceRecord
  citationKey: string | null
  tags: string[]
  /** Positions in `collections`. */
  collections: number[]
  notes: string[]
  highlights: ZoteroHighlight[]
}

interface ZoteroImport {
  /** Parents first. `parent` is a position in this list. */
  collections: { name: string; parent: number | null }[]
  papers: ZoteroPaper[]
}

interface ImportSummary {
  papers: { paperId: string; fileId: string | null }[]
  /** Ones that weren't here before. */
  highlights: number
  asAreas: number
}

/** One step for the whole import. It is made of the commands that the app uses for each part. */
export const importZotero: Command<ZoteroImport, ImportSummary> = {
  name: 'zotero.import',
  label: ({ papers }) => `Import ${plural(papers.length, 'paper')} from Zotero`,
  apply(context, { collections, papers }) {
    const collectionIds: string[] = []
    for (const { name, parent } of collections) {
      const parentId = parent === null ? null : collectionIds[parent]
      collectionIds.push(findOrAddCollection(context, name, parentId))
    }
    const added: ZoteroHighlight[] = []
    const imported = papers.map((paper) => {
      const { paperId, fileId } = paper.known ?? addPaper(context, paper)
      for (const position of paper.collections) {
        setMembers(context, 'collection_papers', collectionIds[position], [paperId], true)
      }
      tag(context, 'paper', paperId, paper.tags)
      addNotes(context, paperId, paper.notes)
      if (fileId) added.push(...addHighlights(context, fileId, paper.highlights))
      return { paperId, fileId }
    })
    const asAreas = added.filter(({ transcription }) => transcription !== null).length
    return { papers: imported, highlights: added.length, asAreas }
  }
}

function addPaper(
  context: CommandContext,
  { file, ids, record, citationKey }: ZoteroPaper
): { paperId: string; fileId: string | null } {
  const added = file
    ? importPapers.apply(context, [{ file, ids }])[0]
    : { paperId: addPaperWithoutPdf(context, ids), fileId: null }
  const { paperId } = added
  if (record.values.title) {
    applyMetadata.apply(context, { paperId, records: [{ record, raw: record }], replace: false })
  }
  if (citationKey && !isKeyTaken(context.db, citationKey, paperId)) {
    context.rows.update('papers', paperId, { citationKey })
  }
  return added
}

function addPaperWithoutPdf({ rows }: CommandContext, ids: PaperIds): string {
  const { id } = rows.insert('papers', { ...ids })
  rows.insert('read_throughs', { paperId: id, number: 1 })
  return id
}

/** Importing twice adds only what is new. */
function addHighlights(
  context: CommandContext,
  fileId: string,
  highlights: readonly ZoteroHighlight[]
): ZoteroHighlight[] {
  const exists = context.db.prepare(
    'SELECT 1 FROM highlights WHERE file_id = ? AND page = ? AND sort_offset = ? AND type = ?'
  )
  const isNew = ({ anchors: [{ page, start }], type }: ZoteroHighlight): boolean =>
    exists.get(fileId, page, start, type) === undefined
  const added = highlights.filter(isNew)
  for (const { transcription, tags, ...highlight } of added) {
    const { id } = createHighlight.apply(context, { ...highlight, fileId })
    if (transcription) context.rows.update('highlights', id, { transcription })
    tag(context, 'highlight', id, tags)
  }
  return added
}

function addNotes(context: CommandContext, paperId: string, notes: readonly string[]): void {
  const exists = context.db.prepare('SELECT 1 FROM notes WHERE paper_id = ? AND body = ?')
  for (const body of notes) {
    if (!exists.get(paperId, body)) createNote.apply(context, { paperId, body })
  }
}

function tag(
  context: CommandContext,
  target: 'paper' | 'highlight',
  id: string,
  names: readonly string[]
): void {
  for (const name of names) setTag.apply(context, { name, target, ids: [id], isTagged: true })
}

function findOrAddCollection(
  context: CommandContext,
  name: string,
  parentId: string | null
): string {
  return (
    findCollection(context.db, name, parentId) ??
    createCollection.apply(context, { name, parentId }).id
  )
}

const findCollection = (db: ReadDatabase, name: string, parentId: string | null): string | null =>
  (db
    .prepare(
      `SELECT id FROM collections
       WHERE name = ? COLLATE NOCASE AND parent_id IS ? AND deleted_at IS NULL`
    )
    .pluck()
    .get(name, parentId) as string | undefined) ?? null
