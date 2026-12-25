import { describe, expect, it } from 'vitest'
import { BackupService } from '../../src/main/backup/backup-service'
import { MergeService } from '../../src/main/backup/merge/merge-service'
import type { MergeChoices, MergeResult } from '../../src/shared/backup'
import type { UserTable } from '../../src/shared/entities'
import { dumpUserData } from '../helpers/database'
import { createLibrary, temporaryFolder, type LibraryHarness } from '../helpers/library'

const QUOTE = 'Readers mark far more than they later use.'

interface Computer extends LibraryHarness {
  backUp(): Promise<string>
  merge(other: Computer, choices?: MergeChoices): Promise<MergeResult>
  restore(path: string): Promise<unknown>
  mergeService: MergeService
  count(table: UserTable): number
}

/** Each computer has its own clock, so no two edits happen at the same moment. */
function computer(start: string): Computer {
  const library = createLibrary(undefined, start)
  const { db, bus, folder } = library
  const backups = new BackupService({
    db,
    library: folder,
    appVersion: '0.0.0',
    safetyFolder: temporaryFolder()
  })
  const mergeService = new MergeService(db, bus, folder)
  const backUp = async (): Promise<string> =>
    (await backups.createIn(temporaryFolder(), 'all')).path
  return {
    ...library,
    backUp,
    mergeService,
    restore: (path) => backups.replaceWith(path),
    merge: async (other, choices = {}) => mergeService.merge(await other.backUp(), choices),
    count: (table) =>
      db.prepare(`SELECT count(*) FROM ${table} WHERE deleted_at IS NULL`).pluck().get() as number
  }
}

/** A desktop and a laptop that start from the same library, with one paper and one highlight. */
async function twoComputers(): Promise<{
  desktop: Computer
  laptop: Computer
  paperId: string
  highlightId: string
}> {
  const desktop = computer('2026-06-01T10:00:00.000Z')
  const { paperId } = await desktop.importFixture('lanterns-v1.pdf')
  const { id: highlightId } = await desktop.highlight(paperId, QUOTE)
  const laptop = computer('2026-06-02T10:00:00.250Z')
  await laptop.restore(await desktop.backUp())
  return { desktop, laptop, paperId, highlightId }
}

const giveReason = (on: Computer, id: string, reason: string): unknown =>
  on.run('highlight.update', { id, patch: { reason } })

describe('merging a library that was changed on two computers', () => {
  it('takes over what is new and what only the other side changed', async () => {
    const { desktop, laptop, paperId, highlightId } = await twoComputers()
    giveReason(laptop, highlightId, 'Written on the train')
    laptop.run('tag.set', { target: 'paper', ids: [paperId], name: 'attention', isTagged: true })
    await laptop.importFixture('tides.pdf')
    desktop.run('paper.update', { ids: [paperId], patch: { status: 'reading' } })

    const result = await desktop.merge(laptop)

    expect(result).toMatchObject({
      added: { papers: 1, highlights: 0, notes: 0 },
      changed: 1,
      conflicts: [],
      pdfsMissing: 0
    })
    expect(desktop.row('highlights', highlightId).reason).toBe('Written on the train')
    expect(desktop.row('papers', paperId).status).toBe('reading')
    expect(desktop.count('tags')).toBe(1)
    const files = desktop.db.prepare('SELECT file_name FROM files').pluck().all() as string[]
    expect(files.every((name) => desktop.folder.has(name))).toBe(true)
  })

  it('combines changes to different fields of one thing', async () => {
    const { desktop, laptop, paperId } = await twoComputers()
    laptop.run('paper.update', { ids: [paperId], patch: { importance: 3 } })
    desktop.run('paper.update', { ids: [paperId], patch: { whyNow: 'For the thesis' } })
    const { conflicts } = await desktop.merge(laptop)
    expect(conflicts).toEqual([])
    expect(desktop.row('papers', paperId)).toMatchObject({
      importance: 3,
      whyNow: 'For the thesis'
    })
  })

  it('lists a field that both changed and does what the user picks', async () => {
    const { desktop, laptop, highlightId } = await twoComputers()
    giveReason(desktop, highlightId, 'From the desktop')
    giveReason(laptop, highlightId, 'From the laptop')

    const before = dumpUserData(desktop.db)
    const { conflicts } = await desktop.mergeService.preview(await laptop.backUp())
    expect(dumpUserData(desktop.db)).toEqual(before)
    expect(conflicts).toEqual([
      expect.objectContaining({
        item: QUOTE,
        field: 'Reason',
        mine: 'From the desktop',
        theirs: 'From the laptop',
        suggested: 'theirs'
      })
    ])
    await desktop.merge(laptop, { [conflicts[0].id]: 'mine' })
    expect(desktop.row('highlights', highlightId).reason).toBe('From the desktop')
  })

  it('takes the newer value when the user leaves a conflict as suggested', async () => {
    const { desktop, laptop, highlightId } = await twoComputers()
    giveReason(desktop, highlightId, 'Older')
    giveReason(laptop, highlightId, 'Newer')
    await desktop.merge(laptop)
    expect(desktop.row('highlights', highlightId).reason).toBe('Newer')
  })

  it('is one step to undo and redo', async () => {
    const { desktop, laptop, highlightId } = await twoComputers()
    giveReason(laptop, highlightId, 'From the laptop')
    await laptop.importFixture('tides.pdf')
    const before = dumpUserData(desktop.db)
    await desktop.merge(laptop)
    const after = dumpUserData(desktop.db)

    expect(desktop.bus.undo()).toBe('Merge backup')
    expect(dumpUserData(desktop.db)).toEqual(before)
    desktop.bus.redo()
    expect(dumpUserData(desktop.db)).toEqual(after)
  })

  it('does not ask again about what was settled, in either direction', async () => {
    const { desktop, laptop, highlightId } = await twoComputers()
    giveReason(desktop, highlightId, 'From the desktop')
    giveReason(laptop, highlightId, 'From the laptop')
    const old = await laptop.backUp()
    const { conflicts } = await desktop.mergeService.preview(old)
    await desktop.mergeService.merge(old, { [conflicts[0].id]: 'mine' })

    const settled = dumpUserData(desktop.db)
    expect(await desktop.mergeService.merge(old, {})).toMatchObject({ changed: 0, conflicts: [] })
    expect(dumpUserData(desktop.db)).toEqual(settled)

    expect((await laptop.merge(desktop)).conflicts).toEqual([])
    expect(laptop.row('highlights', highlightId).reason).toBe('From the desktop')

    giveReason(laptop, highlightId, 'Later, on the laptop')
    expect((await desktop.merge(laptop)).conflicts).toEqual([])
    expect(desktop.row('highlights', highlightId).reason).toBe('Later, on the laptop')
  })

  it('ends with the same library on both sides', async () => {
    const { desktop, laptop, paperId, highlightId } = await twoComputers()
    giveReason(desktop, highlightId, 'From the desktop')
    laptop.run('paper.update', { ids: [paperId], patch: { status: 'read' } })
    laptop.run('note.create', { paperId, body: 'On the go' })
    desktop.run('tag.set', { target: 'paper', ids: [paperId], name: 'reading', isTagged: true })
    await desktop.merge(laptop)
    await laptop.merge(desktop)
    expect(dumpUserData(laptop.db)).toEqual(dumpUserData(desktop.db))
  })

  it('deletes what the other side deleted, unless it was changed here', async () => {
    const { desktop, laptop, paperId, highlightId } = await twoComputers()
    const other = await desktop.highlight(paperId, 'We did not measure whether')
    await laptop.merge(desktop)
    laptop.run('highlight.remove', { ids: [highlightId, other.id] })
    giveReason(desktop, other.id, 'Still matters')

    const { conflicts } = await desktop.merge(laptop)
    expect(conflicts).toEqual([
      expect.objectContaining({ mine: 'Changed', theirs: 'Deleted', suggested: 'mine' })
    ])
    expect(desktop.row('highlights', highlightId).deletedAt).not.toBeNull()
    expect(desktop.row('highlights', other.id)).toMatchObject({
      deletedAt: null,
      reason: 'Still matters'
    })
  })

  it('never puts a collection inside itself', async () => {
    const { desktop, laptop } = await twoComputers()
    const { id: a } = desktop.run('collection.create', { name: 'A', parentId: null })
    const { id: b } = desktop.run('collection.create', { name: 'B', parentId: null })
    await laptop.merge(desktop)
    desktop.run('collection.update', { id: a, patch: { parentId: b } })
    laptop.run('collection.update', { id: b, patch: { parentId: a } })
    await desktop.merge(laptop)
    expect(desktop.row('collections', a).parentId).toBe(b)
    expect(desktop.row('collections', b).parentId).toBeNull()
  })
})

describe('merging libraries that grew apart from the start', () => {
  it('recognizes the same paper, tag and collection, and keeps the highlights of both', async () => {
    const desktop = computer('2026-06-01T10:00:00.000Z')
    const laptop = computer('2026-06-02T10:00:00.250Z')
    const papers: Record<string, string> = {}
    for (const [name, on, words] of [
      ['desktop', desktop, QUOTE],
      ['laptop', laptop, 'We did not measure whether']
    ] as const) {
      const { paperId } = await on.importFixture('lanterns-v1.pdf')
      papers[name] = paperId
      const highlight = await on.highlight(paperId, words)
      const tag = name === 'laptop' ? 'HCI' : 'hci'
      on.run('tag.set', { target: 'paper', ids: [paperId], name: tag, isTagged: true })
      on.run('tag.set', { target: 'highlight', ids: [highlight.id], name: tag, isTagged: true })
      const { id: collectionId } = on.run('collection.create', { name: 'Thesis', parentId: null })
      on.run('collection.setPapers', { collectionId, paperIds: [paperId], isMember: true })
      on.run('metadata.edit', {
        paperId,
        values: { title: 'Lanterns' },
        authors: [
          {
            personId: null,
            name: 'Ada Moreno',
            affiliation: null,
            isCorresponding: false,
            isEqualContribution: false
          }
        ]
      })
    }
    const result = await desktop.merge(laptop)
    expect(result).toMatchObject({ added: { papers: 0, highlights: 1 }, conflicts: [] })
    for (const [table, count] of Object.entries({
      papers: 1,
      files: 1,
      people: 1,
      paper_authors: 1,
      tags: 1,
      paper_tags: 1,
      highlight_tags: 2,
      collections: 1,
      collection_papers: 1,
      read_throughs: 1,
      highlights: 2
    })) {
      expect([table, desktop.count(table as UserTable)]).toEqual([table, count])
    }
    expect(desktop.count('highlights')).toBe(2)

    // Doing it again finds nothing new.
    expect(await desktop.merge(laptop)).toMatchObject({
      added: { papers: 0, highlights: 0, notes: 0 },
      changed: 0,
      conflicts: []
    })
    expect(papers['desktop']).not.toBe(papers['laptop'])
  })

  it('gives files and citation keys that are already in use another name', async () => {
    const desktop = computer('2026-06-01T10:00:00.000Z')
    const laptop = computer('2026-06-02T10:00:00.250Z')
    const mine = await desktop.importFixture('lanterns-v1.pdf')
    const theirs = await laptop.importFixture('tides.pdf')
    desktop.run('citation.setKey', { paperId: mine.paperId, key: 'same2026' })
    laptop.run('citation.setKey', { paperId: theirs.paperId, key: 'same2026' })
    laptop.db.prepare('UPDATE files SET file_name = ?').run(mine.file.fileName)

    await desktop.merge(laptop)
    expect(desktop.row('papers', theirs.paperId).citationKey).toBeNull()
    const { fileName } = desktop.row('files', theirs.file.id)
    expect(fileName).toBe(mine.file.fileName.replace('.pdf', ' (2).pdf'))
  })
})
