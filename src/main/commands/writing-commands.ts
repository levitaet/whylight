import type { CommandInput, CommandName, CommandResult } from '../../shared/commands'
import type { Command } from './command'
import { pick } from './pick'

type CommandOf<N extends CommandName> = Command<CommandInput<N>, CommandResult<N>>

export const createNote: CommandOf<'note.create'> = {
  name: 'note.create',
  label: 'Add note',
  apply: ({ rows }, { paperId, body }) => rows.insert('notes', { paperId, projectId: null, body })
}

export const updateNote: CommandOf<'note.update'> = {
  name: 'note.update',
  label: 'Edit note',
  apply({ rows }, { id, patch }) {
    rows.update('notes', id, pick(patch, ['title', 'body']))
    return null
  }
}

export const removeNote: CommandOf<'note.remove'> = {
  name: 'note.remove',
  label: 'Delete note',
  apply({ rows }, { id }) {
    rows.remove('notes', id)
    return null
  }
}

/** Saving under a name that exists replaces that search. */
export const saveSearch: CommandOf<'search.save'> = {
  name: 'search.save',
  label: 'Save search',
  apply({ rows, db }, { name, query }) {
    const clean = name.trim()
    if (clean === '') throw new Error('A name is needed')
    const existing = db
      .prepare('SELECT id FROM saved_searches WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL')
      .pluck()
      .get(clean) as string | undefined
    return existing
      ? rows.update('saved_searches', existing, { query })
      : rows.insert('saved_searches', { name: clean, query })
  }
}

export const removeSearch: CommandOf<'search.remove'> = {
  name: 'search.remove',
  label: 'Delete saved search',
  apply({ rows }, { id }) {
    rows.remove('saved_searches', id)
    return null
  }
}
