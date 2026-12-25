import type { AnchorState, LibraryFile, PageAnchor } from '../../shared/entities'
import type { PaperIds } from '../../shared/identifiers'
import { plural } from '../../shared/text'
import type { Command, CommandContext } from './command'
import type { NewRow } from './row-writer'

export interface NewPaper {
  file: NewRow<'files'>
  ids: PaperIds
}

export interface ImportedPaper {
  paperId: string
  fileId: string
}

/** One command for the whole batch, so one Ctrl+Z takes back one drop. */
export const importPapers: Command<NewPaper[], ImportedPaper[]> = {
  name: 'paper.import',
  label: (papers) => `Import ${plural(papers.length, 'paper')}`,
  apply: ({ rows }, papers) =>
    papers.map(({ file, ids }) => {
      const paper = rows.insert('papers', { ...ids })
      const { id: fileId } = rows.insert('files', { ...file, paperId: paper.id, kind: 'paper' })
      rows.insert('read_throughs', { paperId: paper.id, number: 1 })
      return { paperId: paper.id, fileId }
    })
}

/** Where a highlight lands in another file. Orphans keep their old anchors for reference. */
export interface HighlightMove {
  id: string
  state: AnchorState
  anchors?: PageAnchor[]
}

interface AttachInput {
  paperId: string
  file: NewRow<'files'>
  moves: HighlightMove[]
}

export const attachFile: Command<AttachInput, LibraryFile> = {
  name: 'file.attach',
  label: 'Attach PDF',
  apply(context, { paperId, file, moves }) {
    const added = context.rows.insert('files', { ...file, paperId, kind: 'paper' })
    makePrimary(context, paperId, added.id, moves)
    return added
  }
}

/** A PDF of handwritten notes about a paper. */
export const attachNotes: Command<{ paperId: string; file: NewRow<'files'> }, LibraryFile> = {
  name: 'file.attachNotes',
  label: 'Attach handwritten notes',
  apply: ({ rows }, { paperId, file }) =>
    rows.insert('files', { ...file, paperId, kind: 'notes', isPrimary: false })
}

export const switchFile: Command<Omit<AttachInput, 'file'> & { fileId: string }, null> = {
  name: 'file.switch',
  label: 'Switch PDF version',
  apply(context, { paperId, fileId, moves }) {
    makePrimary(context, paperId, fileId, moves)
    return null
  }
}

function makePrimary(
  { rows, db }: CommandContext,
  paperId: string,
  fileId: string,
  moves: HighlightMove[]
): void {
  const files = db
    .prepare(`SELECT id FROM files WHERE paper_id = ? AND kind = 'paper' AND deleted_at IS NULL`)
    .all(paperId) as { id: string }[]
  for (const { id } of files) rows.update('files', id, { isPrimary: id === fileId })
  for (const { id, state, anchors } of moves) {
    const position = anchors && {
      anchors,
      page: anchors[0].page,
      sortOffset: anchors[0].start
    }
    rows.update('highlights', id, { fileId, anchorState: state, ...position })
  }
}
