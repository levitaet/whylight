import { describe, expect, it } from 'vitest'
import {
  flattenCollections,
  possibleParents
} from '../../src/renderer/src/organize/collection-tree'
import { drawEdges, layoutGraph, type Point } from '../../src/renderer/src/research/graph-layout'
import { IDLE_AFTER_MS, SittingTracker } from '../../src/renderer/src/reader/sitting-tracker'
import { textWithin, type PageTextItem } from '../../src/shared/page-text'
import type { CollectionSummary, Sitting } from '../../src/shared/views'
import { SHORTCUTS, type ShortcutGroupName } from '../../src/renderer/src/stores/shortcut-catalog'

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

describe('paper graph', () => {
  const size = { width: 700, height: 400 }
  const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

  it('puts linked papers closer than unlinked ones, inside the drawing', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const pairs = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'd', to: 'e' },
      { from: 'e', to: 'f' }
    ]
    const at = layoutGraph(ids, pairs, size)
    expect(distance(at.get('a')!, at.get('b')!)).toBeLessThan(distance(at.get('a')!, at.get('e')!))
    for (const { x, y } of at.values()) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(size.width)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(size.height)
    }
    expect(layoutGraph(ids, pairs, size)).toEqual(at)
  })

  it('handles one paper and none', () => {
    expect(layoutGraph([], [], size).size).toBe(0)
    expect(layoutGraph(['a'], [], size).get('a')).toEqual({ x: 350, y: 200 })
  })

  it('draws one line per direction and joins the labels', () => {
    const at = layoutGraph(['a', 'b'], [{ from: 'a', to: 'b' }], size)
    const edges = drawEdges(
      [
        { from: 'a', to: 'b', label: 'extends' },
        { from: 'a', to: 'b', label: 'cites' },
        { from: 'b', to: 'a', label: 'contradicts' }
      ],
      at
    )
    expect(edges.map(({ label }) => label)).toEqual(['extends, cites', 'contradicts'])
    expect(edges[0].middle).not.toEqual(edges[1].middle)
  })
})

describe('text inside a box', () => {
  const item = (str: string, x: number, y: number, hasEOL = false): PageTextItem => ({
    str,
    hasEOL,
    transform: [10, 0, 0, 10, x, y],
    width: str.length * 5
  })
  const items = [item('first line', 100, 700, true), item('second line', 100, 680, true)]

  it('takes only the characters in it', () => {
    expect(textWithin(items, [90, 690, 400, 720])).toBe('first line')
    expect(textWithin(items, [90, 670, 126, 720])).toBe('first\nsecon')
    expect(textWithin(items, [300, 670, 400, 720])).toBe('')
  })
})

describe('keyboard shortcuts', () => {
  it('never uses the same keys twice where both would work', () => {
    const keysIn = (group: ShortcutGroupName): string[] =>
      Object.values<{ keys: readonly string[] }>(SHORTCUTS[group].actions).flatMap(
        ({ keys }) => keys
      )
    for (const group of Object.keys(SHORTCUTS) as ShortcutGroupName[]) {
      const keys = group === 'everywhere' ? [] : keysIn('everywhere')
      const together = [...keys, ...keysIn(group)]
      expect(new Set(together).size, group).toBe(together.length)
    }
  })
})
