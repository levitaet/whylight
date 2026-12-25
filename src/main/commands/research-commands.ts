import type { CommandInput, CommandName, CommandResult } from '../../shared/commands'
import { ANSWERS_LINK_TYPE, type LinkEnd } from '../../shared/research'
import { plural } from '../../shared/text'
import type { Command, CommandContext, ReadDatabase } from './command'
import { createCitationKey, isValidCitationKey } from './citation-key'
import { pick } from './pick'

type CommandOf<N extends CommandName> = Command<CommandInput<N>, CommandResult<N>>

function requireText(text: string, what: string): string {
  const clean = text.trim()
  if (clean === '') throw new Error(`${what} is needed`)
  return clean
}

// Links

export const createLink: CommandOf<'link.create'> = {
  name: 'link.create',
  label: 'Link items',
  apply({ rows, db }, { typeId, from, to, note }) {
    if (from.id === to.id) throw new Error('An item cannot be linked to itself')
    for (const { type, id } of [from, to]) rows.get(type === 'paper' ? 'papers' : 'highlights', id)
    if (linkExists(db, typeId, from, to)) throw new Error('These are already linked this way')
    return rows.insert('links', {
      typeId,
      fromType: from.type,
      fromId: from.id,
      toType: to.type,
      toId: to.id,
      note: note?.trim() || null
    })
  }
}

const linkExists = (db: ReadDatabase, typeId: string, from: LinkEnd, to: LinkEnd): boolean =>
  db
    .prepare(
      `SELECT 1 FROM links WHERE type_id = ? AND from_id = ? AND to_id = ? AND deleted_at IS NULL`
    )
    .get(typeId, from.id, to.id) !== undefined

export const updateLink: CommandOf<'link.update'> = {
  name: 'link.update',
  label: 'Edit link',
  apply({ rows }, { id, note }) {
    rows.update('links', id, { note: note?.trim() || null })
    return null
  }
}

export const removeLink: CommandOf<'link.remove'> = {
  name: 'link.remove',
  label: 'Delete link',
  apply({ rows }, { id }) {
    rows.remove('links', id)
    return null
  }
}

/** Without an inverse, the name reads the same from both ends. */
export const createLinkType: CommandOf<'linkType.create'> = {
  name: 'linkType.create',
  label: 'Create link type',
  apply({ rows, db }, { name, inverseName }) {
    const position = db.prepare('SELECT count(*) FROM link_types').pluck().get() as number
    const clean = requireText(name, 'A name')
    return rows.insert('link_types', {
      name: clean,
      inverseName: inverseName.trim() || clean,
      position
    })
  }
}

export const updateLinkType: CommandOf<'linkType.update'> = {
  name: 'linkType.update',
  label: 'Edit link type',
  apply({ rows }, { id, patch }) {
    const values = pick(patch, ['name', 'inverseName'])
    if (values.name !== undefined) values.name = requireText(values.name, 'A name')
    if (values.inverseName !== undefined) {
      values.inverseName = requireText(values.inverseName, 'A name')
    }
    rows.update('link_types', id, values)
    return null
  }
}

/** Links keep their type, so a type in use has to stay. */
export const removeLinkType: CommandOf<'linkType.remove'> = {
  name: 'linkType.remove',
  label: 'Delete link type',
  apply({ rows, db }, { id }) {
    if (id === ANSWERS_LINK_TYPE) throw new Error('Questions need this type for their answers')
    const uses = db
      .prepare('SELECT count(*) FROM links WHERE type_id = ? AND deleted_at IS NULL')
      .pluck()
      .get(id) as number
    if (uses > 0) throw new Error(`${plural(uses, 'link')} still use this type`)
    rows.remove('link_types', id)
    return null
  }
}

// Comparison matrices

export const createMatrix: CommandOf<'matrix.create'> = {
  name: 'matrix.create',
  label: 'Create comparison',
  apply: ({ rows }, { name, paperSource, columns }) =>
    rows.insert('matrices', { name: requireText(name, 'A name'), paperSource, columns })
}

export const updateMatrix: CommandOf<'matrix.update'> = {
  name: 'matrix.update',
  label: 'Edit comparison',
  apply({ rows }, { id, patch }) {
    const values = pick(patch, ['name', 'paperSource', 'columns'])
    if (values.name !== undefined) values.name = requireText(values.name, 'A name')
    rows.update('matrices', id, values)
    return null
  }
}

export const removeMatrix: CommandOf<'matrix.remove'> = {
  name: 'matrix.remove',
  label: 'Delete comparison',
  apply({ rows }, { id }) {
    rows.remove('matrices', id)
    return null
  }
}

// Report templates

export const createTemplate: CommandOf<'template.create'> = {
  name: 'template.create',
  label: 'Create report template',
  apply: ({ rows }, { name, body }) =>
    rows.insert('report_templates', { name: requireText(name, 'A name'), body })
}

export const updateTemplate: CommandOf<'template.update'> = {
  name: 'template.update',
  label: 'Edit report template',
  apply({ rows }, { id, patch }) {
    const values = pick(patch, ['name', 'body'])
    if (values.name !== undefined) values.name = requireText(values.name, 'A name')
    rows.update('report_templates', id, values)
    return null
  }
}

export const removeTemplate: CommandOf<'template.remove'> = {
  name: 'template.remove',
  label: 'Delete report template',
  apply({ rows, db }, { id }) {
    const count = db
      .prepare('SELECT count(*) FROM report_templates WHERE deleted_at IS NULL')
      .pluck()
      .get() as number
    if (count === 1) throw new Error('Reports need at least one template')
    rows.remove('report_templates', id)
    return null
  }
}

// Citation keys

/** Gives a key to each paper that has none. Keys never change by themselves after that. */
export const assignCitationKeys: CommandOf<'citation.assignKeys'> = {
  name: 'citation.assignKeys',
  label: 'Create citation keys',
  apply(context, { paperIds }) {
    for (const id of paperIds) {
      const paper = context.rows.get('papers', id)
      if (paper.citationKey) continue
      const author = firstAuthor(context.db, id)
      const base = createCitationKey(author, paper.year, paper.title)
      context.rows.update('papers', id, { citationKey: freeKey(context, base) })
    }
    return null
  }
}

export const setCitationKey: CommandOf<'citation.setKey'> = {
  name: 'citation.setKey',
  label: 'Edit citation key',
  apply({ rows, db }, { paperId, key }) {
    const clean = key.trim()
    if (!isValidCitationKey(clean)) {
      throw new Error('A key can have letters, numbers and - _ : . / +')
    }
    if (isKeyTaken(db, clean, paperId))
      throw new Error('Another paper has this key, maybe one in the trash')
    rows.update('papers', paperId, { citationKey: clean })
    return null
  }
}

function firstAuthor(db: ReadDatabase, paperId: string): string | null {
  const row = db
    .prepare(
      `SELECT coalesce(p.family_name, a.printed_name) FROM paper_authors a
       JOIN people p ON p.id = a.person_id
       WHERE a.paper_id = ? AND a.deleted_at IS NULL ORDER BY a.position LIMIT 1`
    )
    .pluck()
    .get(paperId)
  return (row as string | undefined) ?? null
}

/** he2016deep, he2016deep-2, he2016deep-3, and so on. */
function freeKey({ db }: CommandContext, base: string): string {
  let key = base
  for (let n = 2; isKeyTaken(db, key); n++) key = `${base}-${n}`
  return key
}

/** Papers in the trash keep their key, because they can come back. */
export const isKeyTaken = (db: ReadDatabase, key: string, exceptId = ''): boolean =>
  db
    .prepare('SELECT 1 FROM papers WHERE citation_key = ? COLLATE NOCASE AND id <> ?')
    .get(key, exceptId) !== undefined

// Handwritten notes

export const createClip: CommandOf<'clip.create'> = {
  name: 'clip.create',
  label: 'Cut out handwriting',
  apply({ rows }, { fileId, page, rect, transcription, highlightId }) {
    const { paperId } = rows.get('files', fileId)
    if (!paperId) throw new Error('These notes are not attached to a paper yet')
    const clip = rows.insert('clips', { fileId, page, rect, transcription })
    rows.insert('clip_placements', { clipId: clip.id, paperId, highlightId })
    return clip
  }
}

export const updateClip: CommandOf<'clip.update'> = {
  name: 'clip.update',
  label: 'Edit handwriting transcript',
  apply({ rows }, { id, transcription }) {
    rows.update('clips', id, { transcription })
    return null
  }
}

/** A clip can be in several places. Without a highlight, the place is the paper's extra notes. */
export const fileClip: CommandOf<'clip.file'> = {
  name: 'clip.file',
  label: ({ isFiled }) => (isFiled ? 'Attach handwriting' : 'Detach handwriting'),
  apply({ rows, db }, { id, highlightId, isFiled }) {
    const existing = db
      .prepare(
        `SELECT id FROM clip_placements
         WHERE clip_id = ? AND highlight_id IS ? AND deleted_at IS NULL`
      )
      .pluck()
      .get(id, highlightId) as string | undefined
    if (isFiled && !existing) {
      const { paperId } = rows.get('files', rows.get('clips', id).fileId)
      rows.insert('clip_placements', { clipId: id, paperId: paperId ?? undefined, highlightId })
    }
    if (!isFiled && existing) rows.remove('clip_placements', existing)
    return null
  }
}

export const removeClip: CommandOf<'clip.remove'> = {
  name: 'clip.remove',
  label: 'Delete handwriting clip',
  apply({ rows }, { id }) {
    rows.remove('clips', id)
    return null
  }
}

/** Only for PDFs of notes: a paper's own PDF is replaced, not removed. */
export const removeNotesFile: CommandOf<'notesFile.remove'> = {
  name: 'notesFile.remove',
  label: 'Remove handwritten notes',
  apply({ rows }, { id }) {
    if (rows.get('files', id).kind !== 'notes') throw new Error('This is not a PDF of notes')
    rows.remove('files', id)
    return null
  }
}
