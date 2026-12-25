import type { Database } from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { attachNotes } from '../../src/main/commands/file-commands'
import { itemHistory } from '../../src/main/db/queries/history'
import { listPeople } from '../../src/main/db/queries/profiles'
import { listTrash } from '../../src/main/db/queries/trash'
import type { CommandInput, CommandName } from '../../src/shared/commands'
import { dumpUserData } from '../helpers/database'
import { createLibrary, type LibraryHarness } from '../helpers/library'

const CLAIM = 'Readers mark far more than they later use.'

async function libraryWithHighlight(): Promise<
  LibraryHarness & { paperId: string; highlightId: string }
> {
  const library = createLibrary()
  const { paperId } = await library.importFixture('lanterns-v1.pdf')
  const { id } = await library.highlight(paperId, CLAIM)
  return { ...library, paperId, highlightId: id }
}

type FilledLibrary = Awaited<ReturnType<typeof libraryWithHighlight>>

const NEW_AUTHOR = {
  personId: null,
  affiliation: null,
  isCorresponding: false,
  isEqualContribution: false
}

function addTag({ run, db, paperId }: FilledLibrary, name: string): string {
  run('tag.set', { name, target: 'paper', ids: [paperId], isTagged: true })
  return db.prepare('SELECT id FROM tags WHERE name = ?').pluck().get(name) as string
}

const addField = (run: FilledLibrary['run']): string =>
  run('field.create', { name: 'Sample size', type: 'number', options: [] }).id

const fileOf = (db: Database, paperId: string): string =>
  db.prepare('SELECT id FROM files WHERE paper_id = ?').pluck().get(paperId) as string

const clipInput = (db: Database, paperId: string): CommandInput<'clip.create'> => ({
  fileId: fileOf(db, paperId),
  page: 1,
  rect: [10, 10, 100, 60],
  transcription: '',
  highlightId: null
})

const addLink = ({ run, paperId, highlightId }: FilledLibrary): string =>
  run('link.create', {
    typeId: 'link-extends',
    from: { type: 'highlight', id: highlightId },
    to: { type: 'paper', id: paperId }
  }).id

const addMatrix = (run: FilledLibrary['run']): string =>
  run('matrix.create', { name: 'Methods', paperSource: { type: 'all' }, columns: [] }).id

function addPeople({ run, db, paperId }: FilledLibrary): string[] {
  const authors = ['Ada Moreno', 'A. Moreno'].map((name) => ({ ...NEW_AUTHOR, name }))
  run('metadata.edit', { paperId, authors })
  return listPeople(db).map(({ id }) => id)
}

function addVenues({ run, db, paperId }: FilledLibrary): string[] {
  run('metadata.edit', { paperId, venue: 'JoR' })
  run('metadata.edit', { paperId, venue: 'Journal of Reading' })
  return db.prepare('SELECT id FROM venues ORDER BY name DESC').pluck().all() as string[]
}

/**
 * One input per command. A command without an entry doesn't compile, so none can skip this test.
 * Entries may run other commands first to set the scene.
 */
const INPUTS: { [N in CommandName]: (library: FilledLibrary) => CommandInput<N> } = {
  'paper.update': ({ paperId }) => ({ ids: [paperId], patch: { status: 'read' } }),
  'paper.remove': ({ paperId }) => ({ ids: [paperId] }),
  'metadata.edit': ({ paperId }) => ({
    paperId,
    values: { title: 'Typed by hand', doi: 'https://doi.org/10.1234/X' },
    authors: ['Ada Moreno', 'Lin Petersen'].map((name) => ({ ...NEW_AUTHOR, name })),
    venue: 'Journal of Reading'
  }),
  'metadata.lock': ({ paperId }) => ({ paperId, field: 'year', locked: true }),
  'metadata.keepEmpty': ({ paperId }) => ({ paperId }),
  'person.update': (library) => ({ id: addPeople(library)[0], patch: { notes: 'Met in Lima' } }),
  'person.merge': (library) => {
    const [keepId, mergeId] = addPeople(library)
    return { keepId, mergeId }
  },
  'venue.update': (library) => ({ id: addVenues(library)[0], patch: { rank: 'A*' } }),
  'venue.merge': (library) => {
    const [keepId, mergeId] = addVenues(library)
    return { keepId, mergeId }
  },
  'project.create': () => ({ name: 'Thesis' }),
  'project.update': ({ run }) => ({
    id: run('project.create', { name: 'Thesis' }).id,
    patch: { status: 'archived' }
  }),
  'project.remove': ({ run }) => ({ id: run('project.create', { name: 'Thesis' }).id }),
  'project.setPapers': ({ run, paperId }) => ({
    projectId: run('project.create', { name: 'Thesis' }).id,
    paperIds: [paperId],
    isMember: true
  }),
  'collection.create': () => ({ name: 'Methods', parentId: null }),
  'collection.update': ({ run }) => ({
    id: run('collection.create', { name: 'Methods', parentId: null }).id,
    patch: { name: 'Methodology' }
  }),
  'collection.remove': ({ run }) => {
    const { id } = run('collection.create', { name: 'Methods', parentId: null })
    run('collection.create', { name: 'Inside', parentId: id })
    return { id }
  },
  'collection.setPapers': ({ run, paperId }) => ({
    collectionId: run('collection.create', { name: 'Methods', parentId: null }).id,
    paperIds: [paperId],
    isMember: true
  }),
  'tag.set': ({ highlightId }) => ({
    name: 'method/graphs',
    target: 'highlight',
    ids: [highlightId],
    isTagged: true
  }),
  'tag.update': (library) => ({ id: addTag(library, 'old'), patch: { name: 'new' } }),
  'tag.remove': (library) => ({ id: addTag(library, 'old') }),
  'field.create': () => ({ name: 'Sample size', type: 'number', options: [] }),
  'field.update': ({ run }) => ({ id: addField(run), patch: { name: 'N' } }),
  'field.remove': ({ run }) => ({ id: addField(run) }),
  'field.setValue': ({ run, paperId, highlightId }) => ({
    fieldId: addField(run),
    paperIds: [paperId],
    value: 40,
    highlightId
  }),
  'kind.create': () => ({ name: 'Dataset', icon: 'flag', color: '#888888', hint: 'Its size' }),
  'kind.update': () => ({ id: 'kind-idea', patch: { shortcut: '1' } }),
  'question.answer': ({ highlightId, paperId }) => ({
    highlightId,
    status: 'answered',
    answer: 'Because of attention',
    answeredBy: { type: 'paper', id: paperId }
  }),
  'readThrough.start': ({ paperId }) => ({ paperId, purpose: 'Check the method' }),
  'readThrough.update': ({ db }) => ({
    id: db.prepare('SELECT id FROM read_throughs').pluck().get() as string,
    patch: { takeaway: 'Reasons matter' }
  }),
  'note.create': ({ paperId }) => ({ paperId, body: 'Compare with the tides paper' }),
  'note.update': ({ run, paperId }) => ({
    id: run('note.create', { paperId, body: 'First' }).id,
    patch: { body: 'Second' }
  }),
  'note.remove': ({ run, paperId }) => ({ id: run('note.create', { paperId, body: 'First' }).id }),
  'search.save': () => ({ name: 'Questions', query: { text: '', filters: { year: ['2020'] } } }),
  'search.remove': ({ run }) => ({
    id: run('search.save', { name: 'All', query: { text: 'a', filters: {} } }).id
  }),
  'link.create': ({ paperId, highlightId }) => ({
    typeId: 'link-extends',
    from: { type: 'highlight', id: highlightId },
    to: { type: 'paper', id: paperId }
  }),
  'link.update': (library) => ({ id: addLink(library), note: 'Same data' }),
  'link.remove': (library) => ({ id: addLink(library) }),
  'linkType.create': () => ({ name: 'replicates', inverseName: 'is replicated by' }),
  'linkType.update': () => ({ id: 'link-extends', patch: { name: 'builds on' } }),
  'linkType.remove': () => ({ id: 'link-extends' }),
  'matrix.create': () => ({
    name: 'Methods',
    paperSource: { type: 'all' },
    columns: [{ type: 'paper', field: 'year' }]
  }),
  'matrix.update': ({ run }) => ({ id: addMatrix(run), patch: { name: 'Results' } }),
  'matrix.remove': ({ run }) => ({ id: addMatrix(run) }),
  'template.create': () => ({ name: 'Short', body: '{{summary}}' }),
  'template.update': () => ({ id: 'template-paper-report', patch: { body: '# {{title}}' } }),
  'template.remove': ({ run }) => ({
    id: run('template.create', { name: 'Short', body: '' }).id
  }),
  'citation.assignKeys': ({ paperId }) => ({ paperIds: [paperId] }),
  'citation.setKey': ({ paperId }) => ({ paperId, key: 'moreno2026' }),
  'clip.create': ({ paperId, db }) => clipInput(db, paperId),
  'clip.update': ({ run, db, paperId }) => ({
    id: run('clip.create', clipInput(db, paperId)).id,
    transcription: 'Ask Ada'
  }),
  'clip.file': ({ run, db, paperId, highlightId }) => ({
    id: run('clip.create', clipInput(db, paperId)).id,
    highlightId,
    isFiled: true
  }),
  'clip.remove': ({ run, db, paperId }) => ({
    id: run('clip.create', clipInput(db, paperId)).id
  }),
  'notesFile.remove': ({ bus, row, db, paperId }) => {
    const paper = row('files', fileOf(db, paperId))
    const file = { ...paper, id: undefined, sha256: 'notes', fileName: 'Notes/a.pdf' }
    return { id: bus.execute(attachNotes, { paperId, file }).id }
  },
  'highlight.create': ({ row, highlightId }) => row('highlights', highlightId),
  'highlight.update': ({ highlightId }) => ({ id: highlightId, patch: { reason: 'New' } }),
  'highlight.place': ({ row, highlightId }) => ({
    ...row('highlights', highlightId),
    quoteExact: 'Readers mark'
  }),
  'highlight.remove': ({ highlightId }) => ({ ids: [highlightId] }),
  'trash.restore': ({ run, highlightId }) => {
    run('highlight.remove', { ids: [highlightId] })
    return { items: [{ table: 'highlights', id: highlightId }] }
  },
  'history.restoreVersion': ({ run, db, highlightId }) => {
    run('highlight.update', { id: highlightId, patch: { reason: 'Later' } })
    const [, first] = itemHistory(db, 'highlights', highlightId)
    return { table: 'highlights', id: highlightId, seq: first.seq }
  }
}

describe('every command reverts to identical data', () => {
  it.each(Object.keys(INPUTS) as CommandName[])('%s', async (name) => {
    const library = await libraryWithHighlight()
    const { run, bus, db } = library
    const input = INPUTS[name](library)
    const before = dumpUserData(db)
    run(name, input as never)
    const after = dumpUserData(db)
    expect(after).not.toEqual(before)
    bus.undo()
    expect(dumpUserData(db)).toEqual(before)
    bus.redo()
    expect(dumpUserData(db)).toEqual(after)
  })
})

describe('highlights', () => {
  it('open a question when the kind is a question, and keep it through a change of kind', async () => {
    const { run, highlightId, row } = await libraryWithHighlight()
    expect(row('highlights', highlightId).questionStatus).toBeNull()
    run('highlight.update', { id: highlightId, patch: { kindId: 'kind-question' } })
    expect(row('highlights', highlightId).questionStatus).toBe('open')
  })

  it('ignore fields that are not editable', async () => {
    const { run, highlightId, row } = await libraryWithHighlight()
    const patch = { reason: 'ok', quoteExact: 'forged', id: 'forged' }
    run('highlight.update', { id: highlightId, patch })
    expect(row('highlights', highlightId)).toMatchObject({
      reason: 'ok',
      quoteExact: expect.stringContaining('Readers')
    })
  })
})

describe('trash', () => {
  it('lists deleted items and restores them as they were', async () => {
    const { run, db, paperId, highlightId, row } = await libraryWithHighlight()
    run('highlight.remove', { ids: [highlightId] })
    expect(listTrash(db)).toMatchObject([
      { table: 'highlights', id: highlightId, context: 'lanterns-v1' }
    ])
    run('paper.remove', { ids: [paperId] })
    // The highlight comes back with its paper, so it isn't listed on its own.
    expect(listTrash(db).map(({ table }) => table)).toEqual(['papers'])

    run('trash.restore', { items: [{ table: 'papers', id: paperId }] })
    run('trash.restore', { items: [{ table: 'highlights', id: highlightId }] })
    expect(row('highlights', highlightId).deletedAt).toBeNull()
    expect(listTrash(db)).toEqual([])
  })
})

describe('item history', () => {
  it('lists versions and restores one without touching newer work elsewhere', async () => {
    const { run, bus, db, highlightId, paperId, row } = await libraryWithHighlight()
    const edit = (reason: string): unknown =>
      run('highlight.update', { id: highlightId, patch: { reason } })
    edit('first')
    edit('second')
    run('paper.update', { ids: [paperId], patch: { status: 'reading' } })
    edit('third')

    const history = itemHistory(db, 'highlights', highlightId)
    expect(history.slice(0, 3).map(({ changes }) => changes)).toEqual([
      [{ field: 'reason', before: 'second', after: 'third' }],
      [{ field: 'reason', before: 'first', after: 'second' }],
      [{ field: 'reason', before: `Because of "${CLAIM}"`, after: 'first' }]
    ])

    const { seq } = history[2]
    run('history.restoreVersion', { table: 'highlights', id: highlightId, seq })
    expect(row('highlights', highlightId).reason).toBe('first')
    expect(row('papers', paperId).status).toBe('reading')
    bus.undo()
    expect(row('highlights', highlightId).reason).toBe('third')
  })
})
