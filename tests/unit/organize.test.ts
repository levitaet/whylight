import { describe, expect, it } from 'vitest'
import { currentReadThrough } from '../../src/main/commands/highlight-commands'
import type { CustomFieldType, CustomFieldValue } from '../../src/shared/entities'
import { dumpUserData } from '../helpers/database'
import {
  getMemberships,
  listCollections,
  listProjects,
  listTags
} from '../../src/main/db/queries/organize'
import { listHighlightExtras, listProjectHighlights } from '../../src/main/db/queries/highlights'
import { SittingStore } from '../../src/main/sitting-store'
import { createLibrary, type LibraryHarness } from '../helpers/library'

interface Papers extends LibraryHarness {
  first: string
  second: string
  /** Live rows of a table. */
  live(table: string): Record<string, unknown>[]
}

async function twoPapers(): Promise<Papers> {
  const library = createLibrary()
  const { paperId: first } = await library.importFixture('lanterns-v1.pdf')
  const { paperId: second } = await library.importFixture('tides.pdf')
  const live: Papers['live'] = (table) =>
    library.db.prepare(`SELECT * FROM ${table} WHERE deleted_at IS NULL`).all() as never
  return { ...library, first, second, live }
}

describe('bulk changes', () => {
  it('are one undo step, and leave papers that are already in alone', async () => {
    const { run, bus, live, first, second } = await twoPapers()
    const { id: projectId } = run('project.create', { name: 'Thesis' })
    run('project.setPapers', { projectId, paperIds: [first], isMember: true })
    run('project.setPapers', { projectId, paperIds: [first, second, second], isMember: true })
    expect(live('project_papers')).toHaveLength(2)
    expect(bus.undo()).toBe('Add 3 papers to project')
    expect(live('project_papers')).toMatchObject([{ paper_id: first }])
  })

  it('do nothing to undo when nothing changes', async () => {
    const { run, bus, first } = await twoPapers()
    const { undo } = bus.undoState()
    run('tag.set', { name: 'unknown', target: 'paper', ids: [first], isTagged: false })
    expect(bus.undoState().undo).toBe(undo)
  })
})

describe('collections', () => {
  it('cannot be moved into themselves or below', async () => {
    const { run, row } = await twoPapers()
    const top = run('collection.create', { name: 'Top', parentId: null }).id
    const middle = run('collection.create', { name: 'Middle', parentId: top }).id
    const bottom = run('collection.create', { name: 'Bottom', parentId: middle }).id
    for (const parentId of [top, bottom]) {
      expect(() => run('collection.update', { id: top, patch: { parentId } })).toThrow('itself')
    }
    run('collection.update', { id: bottom, patch: { parentId: top } })
    expect(row('collections', bottom).parentId).toBe(top)
  })

  it('hand their children to the level above when deleted', async () => {
    const { run, row } = await twoPapers()
    const top = run('collection.create', { name: 'Top', parentId: null }).id
    const middle = run('collection.create', { name: 'Middle', parentId: top }).id
    const bottom = run('collection.create', { name: 'Bottom', parentId: middle }).id
    run('collection.remove', { id: middle })
    expect(row('collections', bottom).parentId).toBe(top)
  })
})

describe('tags', () => {
  it('are the same tag whatever the capitals and spaces', async () => {
    const { run, live, first, second } = await twoPapers()
    run('tag.set', { name: 'Method / Graphs', target: 'paper', ids: [first], isTagged: true })
    run('tag.set', { name: 'method/graphs/', target: 'paper', ids: [second], isTagged: true })
    expect(live('tags')).toMatchObject([{ name: 'Method/Graphs' }])
    expect(live('paper_tags')).toHaveLength(2)
    expect(() =>
      run('tag.set', { name: ' / ', target: 'paper', ids: [first], isTagged: true })
    ).toThrow()
  })

  it('join when one is renamed to the other', async () => {
    const { run, db, live, first, second } = await twoPapers()
    run('tag.set', { name: 'gnn', target: 'paper', ids: [first, second], isTagged: true })
    run('tag.set', { name: 'graphs', target: 'paper', ids: [first], isTagged: true })
    const id = db.prepare(`SELECT id FROM tags WHERE name = 'gnn'`).pluck().get() as string
    run('tag.update', { id, patch: { name: 'Graphs' } })
    expect(live('tags')).toMatchObject([{ name: 'graphs' }])
    const tagId = live('tags')[0]['id']
    expect(live('paper_tags').filter((row) => row['tag_id'] === tagId)).toHaveLength(2)

    // The old one can't come back under a name of its own that is free again, but not a taken one.
    run('tag.set', { name: 'gnn', target: 'paper', ids: [first], isTagged: true })
    expect(() => run('trash.restore', { items: [{ table: 'tags', id }] })).toThrow('exists already')
  })
})

describe('custom fields', () => {
  it.each<[CustomFieldType, CustomFieldValue, CustomFieldValue]>([
    ['number', 40, 'forty'],
    ['date', '2026-05-01', 'soon'],
    ['select', 'RCT', 'Survey'],
    ['multi_select', ['RCT', 'Cohort'], ['RCT', 'Survey']],
    ['text', 'anything', 4]
  ])('of type %s take %j but not %j', async (type, good, bad) => {
    const { run, live, first, second } = await twoPapers()
    const options = ['RCT', 'Cohort']
    const { id: fieldId } = run('field.create', { name: 'Design', type, options })
    const paperIds = [first, second]
    run('field.setValue', { fieldId, paperIds, value: good })
    expect(live('custom_values').map(({ value }) => JSON.parse(String(value)))).toEqual([
      good,
      good
    ])
    expect(() => run('field.setValue', { fieldId, paperIds, value: bad })).toThrow('does not fit')
  })

  it('keep the cited highlight when only the value changes', async () => {
    const { run, live, highlight, first } = await twoPapers()
    const { id: fieldId } = run('field.create', { name: 'N', type: 'number', options: [] })
    const { id: highlightId } = await highlight(first, 'forty readers')
    run('field.setValue', { fieldId, paperIds: [first], value: 4, highlightId })
    run('field.setValue', { fieldId, paperIds: [first], value: 40 })
    expect(live('custom_values')).toMatchObject([{ value: '40', highlight_id: highlightId }])
  })
})

describe('highlight kinds', () => {
  it('take a shortcut from the kind that had it', async () => {
    const { run, row } = await twoPapers()
    run('kind.update', { id: 'kind-idea', patch: { shortcut: '1' } })
    expect(row('highlight_kinds', 'kind-idea').shortcut).toBe('1')
    expect(row('highlight_kinds', 'kind-key-claim').shortcut).toBeNull()
  })
})

describe('questions', () => {
  it('keep one answering link, and reopen without losing the answer', async () => {
    const { run, live, row, highlight, first, second } = await twoPapers()
    const { id: highlightId } = await highlight(first, 'Readers mark', 'kind-question')
    const answer = (id: string): unknown =>
      run('question.answer', {
        highlightId,
        status: 'answered',
        answer: 'Yes',
        answeredBy: { type: 'paper', id }
      })
    answer(first)
    answer(second)
    expect(live('links')).toMatchObject([{ from_id: second, to_id: highlightId }])
    expect(row('highlights', highlightId).answeredAt).not.toBeNull()

    run('question.answer', { highlightId, status: 'open' })
    expect(row('highlights', highlightId)).toMatchObject({
      questionStatus: 'open',
      answer: 'Yes',
      answeredAt: null
    })
    expect(live('links')).toHaveLength(1)
  })
})

describe('read-throughs', () => {
  it('collect new highlights and leave old ones in their layer', async () => {
    const { run, db, highlight, first, bus } = await twoPapers()
    const old = await highlight(first, 'Readers mark')
    const second = run('readThrough.start', { paperId: first, purpose: ' ' })
    expect(second).toMatchObject({ number: 2, purpose: null })
    const fresh = await highlight(first, 'forty readers')
    expect(fresh.readThroughId).toBe(second.id)
    expect(old.readThroughId).not.toBe(second.id)

    bus.undo()
    const before = dumpUserData(db)
    bus.undo()
    bus.redo()
    expect(dumpUserData(db)).toEqual(before)
    expect(currentReadThrough(db, first).id).toBe(second.id)
  })
})

describe('reading back how things are organized', () => {
  it('counts only papers and highlights that still exist', async () => {
    const { run, db, highlight, first, second } = await twoPapers()
    const { id: projectId } = run('project.create', { name: 'Thesis' })
    const { id: collectionId } = run('collection.create', { name: 'Methods', parentId: null })
    run('project.setPapers', { projectId, paperIds: [first, second], isMember: true })
    run('collection.setPapers', { collectionId, paperIds: [first, second], isMember: true })
    const question = await highlight(first, 'Readers mark', 'kind-question')
    run('tag.set', { name: 'x', target: 'highlight', ids: [question.id], isTagged: true })
    run('tag.set', { name: 'x', target: 'paper', ids: [first, second], isTagged: true })
    expect(listProjects(db)).toMatchObject([{ paperCount: 2, openQuestions: 1 }])
    expect(listProjectHighlights(db, projectId)).toMatchObject([
      { id: question.id, paperTitle: 'lanterns-v1' }
    ])
    expect(getMemberships(db, [first, second]).projects).toEqual({ [projectId]: 2 })

    run('paper.remove', { ids: [first] })
    expect(listProjects(db)).toMatchObject([{ paperCount: 1, openQuestions: 0 }])
    expect(listCollections(db)).toMatchObject([{ paperIds: [second] }])
    expect(listTags(db)).toMatchObject([{ paperCount: 1, highlightCount: 0 }])
    expect(listProjectHighlights(db, projectId)).toEqual([])
  })

  it('gives the tags and the answer of each highlight', async () => {
    const { run, db, highlight, first, second } = await twoPapers()
    const question = await highlight(first, 'Readers mark', 'kind-question')
    await highlight(first, 'forty readers')
    run('tag.set', { name: 'b', target: 'highlight', ids: [question.id], isTagged: true })
    run('tag.set', { name: 'a', target: 'highlight', ids: [question.id], isTagged: true })
    run('question.answer', {
      highlightId: question.id,
      status: 'answered',
      answeredBy: { type: 'paper', id: second }
    })
    expect(listHighlightExtras(db, first)).toEqual({
      [question.id]: {
        tags: ['a', 'b'],
        answeredBy: { type: 'paper', id: second, paperId: second, label: 'tides' }
      }
    })
  })
})

describe('saved searches', () => {
  it('are replaced when saved under the same name', async () => {
    const { run, live } = await twoPapers()
    run('search.save', { name: 'Mine', query: { text: 'a', filters: {} } })
    run('search.save', { name: ' mine ', query: { text: 'b', filters: {} } })
    expect(live('saved_searches')).toMatchObject([{ name: 'Mine' }])
    expect(live('saved_searches')[0]['query']).toContain('"b"')
  })
})

describe('sittings', () => {
  it('grow while they last, and very short ones are not kept', async () => {
    const { db, first } = await twoPapers()
    const store = new SittingStore(db)
    const sitting = {
      id: 's1',
      paperId: first,
      readThroughId: null,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: '2026-01-01T10:00:05.000Z',
      activeSeconds: 5,
      firstPage: 1,
      lastPage: 1
    }
    store.save(sitting)
    expect(store.list(first)).toEqual([])
    store.save({ ...sitting, activeSeconds: 60 })
    store.save({ ...sitting, activeSeconds: 600, lastPage: 9 })
    expect(store.list(first)).toMatchObject([{ activeSeconds: 600, lastPage: 9 }])
  })
})
