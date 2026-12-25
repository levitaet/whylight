import type { CommandInput } from '../../shared/commands'
import type { Highlight, HighlightKind, ReadThrough } from '../../shared/entities'
import { ANSWERS_LINK_TYPE } from '../../shared/research'
import type { Command } from './command'
import { currentReadThrough } from './highlight-commands'
import { pick } from './pick'

const KIND_FIELDS = [
  'name',
  'icon',
  'color',
  'hint',
  'shortcut',
  'position',
  'isRetired',
  'isQuestion',
  'showBadge'
] as const

export const createKind: Command<CommandInput<'kind.create'>, HighlightKind> = {
  name: 'kind.create',
  label: 'Create highlight kind',
  apply({ rows, db }, input) {
    const position = db.prepare('SELECT max(position) + 1 FROM highlight_kinds').pluck().get()
    return rows.insert('highlight_kinds', {
      shortcut: null,
      ...pick(input, ['name', 'icon', 'color', 'hint']),
      position: position as number
    })
  }
}

/** Kinds are retired, never deleted, because old highlights keep using them. */
export const updateKind: Command<CommandInput<'kind.update'>, null> = {
  name: 'kind.update',
  label: 'Edit highlight kind',
  apply({ rows, db }, { id, patch }) {
    const values = pick(patch, KIND_FIELDS)
    if (values.shortcut) {
      // One key, one kind: the kind that had it gives it up.
      const others = db
        .prepare('SELECT id FROM highlight_kinds WHERE shortcut = ? AND id <> ?')
        .pluck()
        .all(values.shortcut, id) as string[]
      for (const other of others) rows.update('highlight_kinds', other, { shortcut: null })
    }
    rows.update('highlight_kinds', id, values)
    return null
  }
}

/** Opens, answers or drops a question. The answer itself can also be a link to another item. */
export const answerQuestion: Command<CommandInput<'question.answer'>, Highlight> = {
  name: 'question.answer',
  label: ({ status }) =>
    ({ answered: 'Answer question', open: 'Reopen question', dropped: 'Drop question' })[status],
  apply({ rows, db, now }, { highlightId, status, answer, answeredBy }) {
    if (answeredBy !== undefined) {
      const earlier = db
        .prepare(
          `SELECT id FROM links WHERE type_id = '${ANSWERS_LINK_TYPE}' AND to_id = ? AND deleted_at IS NULL`
        )
        .pluck()
        .all(highlightId) as string[]
      for (const id of earlier) rows.remove('links', id)
      if (answeredBy) {
        rows.insert('links', {
          typeId: ANSWERS_LINK_TYPE,
          fromType: answeredBy.type,
          fromId: answeredBy.id,
          toType: 'highlight',
          toId: highlightId
        })
      }
    }
    return rows.update('highlights', highlightId, {
      questionStatus: status,
      answer: answer === undefined ? undefined : answer?.trim() || null,
      answeredAt: status === 'answered' ? now() : null
    })
  }
}

/** Highlights made from now on belong to the new layer. */
export const startReadThrough: Command<CommandInput<'readThrough.start'>, ReadThrough> = {
  name: 'readThrough.start',
  label: 'Start read-through',
  apply({ rows, db, now }, { paperId, purpose }) {
    const current = currentReadThrough(db, paperId)
    if (!current.finishedAt) rows.update('read_throughs', current.id, { finishedAt: now() })
    return rows.insert('read_throughs', {
      paperId,
      number: current.number + 1,
      purpose: purpose?.trim() || null
    })
  }
}

export const updateReadThrough: Command<CommandInput<'readThrough.update'>, null> = {
  name: 'readThrough.update',
  label: 'Edit read-through',
  apply({ rows }, { id, patch }) {
    const fields = ['name', 'purpose', 'depth', 'takeaway', 'citeFor', 'nextSteps'] as const
    rows.update('read_throughs', id, pick(patch, fields))
    return null
  }
}
