import { describe, expect, it } from 'vitest'
import {
  flattenCollections,
  possibleParents
} from '../../src/renderer/src/organize/collection-tree'
import { IDLE_AFTER_MS, SittingTracker } from '../../src/renderer/src/reader/sitting-tracker'
import type { CollectionSummary, Sitting } from '../../src/shared/views'

describe('collection tree', () => {
  const collection = (
    id: string,
    parentId: string | null,
    paperIds: string[]
  ): CollectionSummary => ({
    id,
    name: id,
    parentId,
    paperIds,
    position: 0,
    createdAt: '',
    updatedAt: '',
    deletedAt: null
  })
  const nodes = flattenCollections([
    collection('a', null, ['p1']),
    collection('z', null, []),
    collection('a1', 'a', ['p1', 'p2']),
    collection('a11', 'a1', ['p3'])
  ])

  it('lists children under their parent and counts each paper once', () => {
    expect(nodes.map(({ id, depth, paperIds }) => [id, depth, paperIds.size])).toEqual([
      ['a', 0, 3],
      ['a1', 1, 3],
      ['a11', 2, 1],
      ['z', 0, 0]
    ])
  })

  it('never offers to move a collection into itself or below', () => {
    const parents = (id: string): string[] => possibleParents(nodes, id).map((node) => node.id)
    expect(parents('a')).toEqual(['z'])
    expect(parents('a1')).toEqual(['a', 'z'])
    expect(parents('z')).toEqual(['a', 'a1', 'a11'])
  })
})

describe('SittingTracker', () => {
  function setup(): { tracker: SittingTracker; wait: (ms: number) => void; saved: Sitting[] } {
    let now = Date.parse('2026-01-01T10:00:00Z')
    let ids = 0
    const saved: Sitting[] = []
    const tracker = new SittingTracker({
      paperId: 'p',
      readThroughId: 'r',
      save: (sitting) => saved.push(sitting),
      now: () => now,
      createId: () => `s${++ids}`
    })
    return { tracker, saved, wait: (ms) => (now += ms) }
  }

  it('measures from the first to the last sign of life, and the pages covered', () => {
    const { tracker, wait, saved } = setup()
    tracker.activity(3)
    wait(60_000)
    tracker.activity(5)
    wait(60_000)
    tracker.activity(4)
    wait(200_000)
    tracker.finish()
    expect(saved.at(-1)).toMatchObject({ activeSeconds: 120, firstPage: 3, lastPage: 5 })
  })

  it('starts a new sitting after a long pause', () => {
    const { tracker, wait, saved } = setup()
    tracker.activity(1)
    wait(60_000)
    tracker.activity(1)
    wait(IDLE_AFTER_MS + 1)
    tracker.activity(2)
    tracker.finish()
    const last = new Map(saved.map((sitting) => [sitting.id, sitting]))
    expect(last.get('s1')).toMatchObject({ activeSeconds: 60, lastPage: 1 })
    expect(last.get('s2')).toMatchObject({ activeSeconds: 0, firstPage: 2 })
  })

  it('has nothing to save when nothing happened', () => {
    const { tracker, saved } = setup()
    tracker.finish()
    expect(saved).toEqual([])
  })
})
