import type { CommandInput, CommandName, CommandResult } from '../../shared/commands'
import type { Collection, CustomField, CustomFieldValue, Tag } from '../../shared/entities'
import { plural } from '../../shared/text'
import { decodeRow, decodeRows } from '../db/row-codec'
import type { Command, CommandContext, ReadDatabase } from './command'
import { setMembers } from './membership'
import { pick } from './pick'

type CommandOf<N extends CommandName> = Command<CommandInput<N>, CommandResult<N>>

const membershipLabel = (isMember: boolean, count: number, noun: string, group: string): string =>
  `${isMember ? 'Add' : 'Remove'} ${plural(count, noun)} ${isMember ? 'to' : 'from'} ${group}`

/** Names are what the user sees everywhere, so an empty one would be a blank line in every list. */
function requireName(name: string): string {
  const clean = name.trim()
  if (clean === '') throw new Error('A name is needed')
  return clean
}

// Projects

export const createProject: CommandOf<'project.create'> = {
  name: 'project.create',
  label: 'Create project',
  apply: ({ rows }, { name }) => rows.insert('projects', { name: requireName(name) })
}

export const updateProject: CommandOf<'project.update'> = {
  name: 'project.update',
  label: ({ patch: { status } }) =>
    status === 'archived'
      ? 'Archive project'
      : status === 'active'
        ? 'Reopen project'
        : 'Edit project',
  apply({ rows }, { id, patch }) {
    const values = pick(patch, ['name', 'description', 'status', 'color', 'deadline'])
    if (values.name !== undefined) values.name = requireName(values.name)
    rows.update('projects', id, values)
    return null
  }
}

export const removeProject: CommandOf<'project.remove'> = {
  name: 'project.remove',
  label: 'Delete project',
  apply({ rows }, { id }) {
    rows.remove('projects', id)
    return null
  }
}

export const setProjectPapers: CommandOf<'project.setPapers'> = {
  name: 'project.setPapers',
  label: ({ paperIds, isMember }) => membershipLabel(isMember, paperIds.length, 'paper', 'project'),
  apply(context, { projectId, paperIds, isMember }) {
    setMembers(context, 'project_papers', projectId, paperIds, isMember)
    return null
  }
}

// Collections

export const createCollection: CommandOf<'collection.create'> = {
  name: 'collection.create',
  label: 'Create collection',
  apply: ({ rows }, { name, parentId }) =>
    rows.insert('collections', { name: requireName(name), parentId })
}

export const updateCollection: CommandOf<'collection.update'> = {
  name: 'collection.update',
  label: ({ patch }) => (patch.parentId === undefined ? 'Rename collection' : 'Move collection'),
  apply({ rows, db }, { id, patch }) {
    const values = pick(patch, ['name', 'parentId'])
    if (values.name !== undefined) values.name = requireName(values.name)
    if (values.parentId && isInside(db, values.parentId, id)) {
      throw new Error('A collection cannot be moved into itself')
    }
    rows.update('collections', id, values)
    return null
  }
}

/** Whether `id` is `ancestorId` or somewhere below it. */
export function isInside(db: ReadDatabase, id: string, ancestorId: string): boolean {
  const parentOf = db.prepare('SELECT parent_id FROM collections WHERE id = ?').pluck()
  for (let at: string | null = id; at; at = (parentOf.get(at) as string | null) ?? null) {
    if (at === ancestorId) return true
  }
  return false
}

/** Collections inside it move up a level, so deleting one never hides others. */
export const removeCollection: CommandOf<'collection.remove'> = {
  name: 'collection.remove',
  label: 'Delete collection',
  apply({ rows, db }, { id }) {
    const { parentId } = rows.get('collections', id)
    const children = decodeRows<Collection>(
      db.prepare('SELECT * FROM collections WHERE parent_id = ? AND deleted_at IS NULL').all(id)
    )
    for (const child of children) rows.update('collections', child.id, { parentId })
    rows.remove('collections', id)
    return null
  }
}

export const setCollectionPapers: CommandOf<'collection.setPapers'> = {
  name: 'collection.setPapers',
  label: ({ paperIds, isMember }) =>
    membershipLabel(isMember, paperIds.length, 'paper', 'collection'),
  apply(context, { collectionId, paperIds, isMember }) {
    setMembers(context, 'collection_papers', collectionId, paperIds, isMember)
    return null
  }
}

// Tags

/** Creates the tag when it is new. */
export const setTag: CommandOf<'tag.set'> = {
  name: 'tag.set',
  label: ({ name, isTagged }) => (isTagged ? `Tag with "${name}"` : `Remove tag "${name}"`),
  apply(context, { name, target, ids, isTagged }) {
    const tag = findTag(context.db, name)
    if (!tag && !isTagged) return null
    const tagId = tag?.id ?? context.rows.insert('tags', { name: cleanTagName(name) }).id
    setMembers(context, target === 'paper' ? 'paper_tags' : 'highlight_tags', tagId, ids, isTagged)
    return null
  }
}

/** Renaming to a name that is taken joins the two tags. */
export const updateTag: CommandOf<'tag.update'> = {
  name: 'tag.update',
  label: 'Edit tag',
  apply(context, { id, patch }) {
    const values = pick(patch, ['name', 'color'])
    if (values.name !== undefined) values.name = cleanTagName(values.name)
    const other = values.name === undefined ? null : findTag(context.db, values.name)
    if (other && other.id !== id) joinTags(context, other.id, id)
    else context.rows.update('tags', id, values)
    return null
  }
}

export const removeTag: CommandOf<'tag.remove'> = {
  name: 'tag.remove',
  label: 'Delete tag',
  apply({ rows }, { id }) {
    rows.remove('tags', id)
    return null
  }
}

/** Slashes nest tags, so stray ones and spaces around them would make look-alikes. */
const cleanTagName = (name: string): string =>
  requireName(
    name
      .split('/')
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .join('/')
  )

function findTag(db: ReadDatabase, name: string): Tag | null {
  const row = db
    .prepare('SELECT * FROM tags WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL')
    .get(cleanTagName(name))
  return row ? decodeRow<Tag>(row) : null
}

function joinTags(context: CommandContext, keepId: string, removeId: string): void {
  const idsIn = (table: string, column: string): string[] =>
    context.db
      .prepare(`SELECT ${column} FROM ${table} WHERE tag_id = ? AND deleted_at IS NULL`)
      .pluck()
      .all(removeId) as string[]
  setMembers(context, 'paper_tags', keepId, idsIn('paper_tags', 'paper_id'), true)
  setMembers(context, 'highlight_tags', keepId, idsIn('highlight_tags', 'highlight_id'), true)
  context.rows.remove('tags', removeId)
}

// Custom fields

export const createField: CommandOf<'field.create'> = {
  name: 'field.create',
  label: 'Create field',
  apply({ rows, db }, { name, type, options }) {
    const position = db.prepare('SELECT count(*) FROM custom_fields').pluck().get() as number
    return rows.insert('custom_fields', { name: requireName(name), type, options, position })
  }
}

export const updateField: CommandOf<'field.update'> = {
  name: 'field.update',
  label: 'Edit field',
  apply({ rows }, { id, patch }) {
    const values = pick(patch, ['name', 'options', 'position'])
    if (values.name !== undefined) values.name = requireName(values.name)
    rows.update('custom_fields', id, values)
    return null
  }
}

export const removeField: CommandOf<'field.remove'> = {
  name: 'field.remove',
  label: 'Delete field',
  apply({ rows }, { id }) {
    rows.remove('custom_fields', id)
    return null
  }
}

export const setFieldValue: CommandOf<'field.setValue'> = {
  name: 'field.setValue',
  label: ({ paperIds }) =>
    paperIds.length === 1
      ? 'Edit field value'
      : `Edit field on ${plural(paperIds.length, 'paper')}`,
  apply({ rows, db }, { fieldId, paperIds, value, highlightId }) {
    const field = rows.get('custom_fields', fieldId)
    const clean = cleanFieldValue(field, value)
    const existing = db
      .prepare(
        'SELECT id FROM custom_values WHERE field_id = ? AND paper_id = ? AND deleted_at IS NULL'
      )
      .pluck()
    for (const paperId of paperIds) {
      const id = existing.get(fieldId, paperId) as string | undefined
      if (id) rows.update('custom_values', id, { value: clean, highlightId })
      else rows.insert('custom_values', { fieldId, paperId, value: clean, highlightId })
    }
    return null
  }
}

/** Values come from forms and must match the field, or sorting and filtering would break. */
function cleanFieldValue(
  { type, options, name }: CustomField,
  value: CustomFieldValue | null
): CustomFieldValue | null {
  if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) return null
  const isValid = {
    text: typeof value === 'string',
    number: typeof value === 'number' && Number.isFinite(value),
    date: typeof value === 'string' && !Number.isNaN(Date.parse(value)),
    select: typeof value === 'string' && options.includes(value),
    multi_select: Array.isArray(value) && value.every((item) => options.includes(item))
  }[type]
  if (!isValid) throw new Error(`This value does not fit the field "${name}"`)
  return value
}
