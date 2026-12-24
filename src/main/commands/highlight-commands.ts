import type { CommandInput, HighlightPlacement } from '../../shared/commands'
import type { Highlight, ReadThrough } from '../../shared/entities'
import { plural } from '../../shared/text'
import { decodeRow } from '../db/row-codec'
import type { Command, CommandContext, ReadDatabase } from './command'
import { pick } from './pick'

const EDITABLE = [
  'kindId',
  'reason',
  'paraphrase',
  'transcription',
  'color',
  'importance',
  'readThroughId'
] as const

export const createHighlight: Command<CommandInput<'highlight.create'>, Highlight> = {
  name: 'highlight.create',
  label: 'Add highlight',
  apply({ rows, db }, input) {
    const file = rows.get('files', input.fileId)
    if (!file.paperId) throw new Error('This PDF is not attached to a paper yet')
    return rows.insert('highlights', {
      ...placement(input),
      paperId: file.paperId,
      fileId: file.id,
      readThroughId: currentReadThrough(db, file.paperId).id,
      kindId: input.kindId,
      type: input.type,
      reason: input.reason ?? '',
      questionStatus: initialQuestionStatus(rows, input.kindId)
    })
  }
}

export const updateHighlight: Command<CommandInput<'highlight.update'>, Highlight> = {
  name: 'highlight.update',
  label: ({ patch }) => {
    if (patch.reason !== undefined) return 'Edit reason'
    if (patch.kindId !== undefined) return 'Change highlight kind'
    return 'Edit highlight'
  },
  apply({ rows }, { id, patch }) {
    const allowed = pick(patch, EDITABLE)
    if (!allowed.kindId) return rows.update('highlights', id, allowed)
    const { questionStatus } = rows.get('highlights', id)
    return rows.update('highlights', id, {
      ...allowed,
      // An answer survives a change of kind and back.
      questionStatus: questionStatus ?? initialQuestionStatus(rows, allowed.kindId)
    })
  }
}

export const placeHighlight: Command<CommandInput<'highlight.place'>, Highlight> = {
  name: 'highlight.place',
  label: 'Move highlight',
  apply: ({ rows }, { id, ...input }) =>
    rows.update('highlights', id, { ...placement(input), anchorState: 'attached' })
}

export const removeHighlights: Command<CommandInput<'highlight.remove'>, null> = {
  name: 'highlight.remove',
  label: ({ ids }) => `Delete ${plural(ids.length, 'highlight')}`,
  apply({ rows }, { ids }) {
    for (const id of ids) rows.remove('highlights', id)
    return null
  }
}

function placement(
  input: HighlightPlacement
): HighlightPlacement & Pick<Highlight, 'page' | 'sortOffset'> {
  const [first] = input.anchors
  if (!first) throw new Error('A highlight needs at least one anchor')
  return {
    anchors: input.anchors,
    quoteExact: input.quoteExact,
    quotePrefix: input.quotePrefix,
    quoteSuffix: input.quoteSuffix,
    page: first.page,
    sortOffset: first.start
  }
}

function initialQuestionStatus(rows: CommandContext['rows'], kindId: string): 'open' | null {
  return rows.get('highlight_kinds', kindId).isQuestion ? 'open' : null
}

/** The newest read-through that still exists. Every import creates the first one. */
export function currentReadThrough(db: ReadDatabase, paperId: string): ReadThrough {
  const row = db
    .prepare(
      `SELECT * FROM read_throughs WHERE paper_id = ? AND deleted_at IS NULL
       ORDER BY number DESC LIMIT 1`
    )
    .get(paperId)
  if (!row) throw new Error('This paper has no read-through')
  return decodeRow<ReadThrough>(row)
}
