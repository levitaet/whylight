import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JobQueue, RetryLaterError, type JobHandlers } from '../../src/main/jobs/job-queue'
import { JobStore } from '../../src/main/jobs/job-store'
import { createTestLibrary } from '../helpers/database'

beforeEach(() => void vi.useFakeTimers({ now: Date.parse('2026-06-01T10:00:00Z') }))
afterEach(() => void vi.useRealTimers())

function createQueue(
  run: (paperId: string) => Promise<void>,
  { db } = createTestLibrary()
): { queue: JobQueue; gaveUp: string[]; states: () => string[] } {
  const gaveUp: string[] = []
  const handlers: JobHandlers = {
    metadata: {
      run: ({ paperId }) => run(paperId),
      onGaveUp: ({ paperId }) => void gaveUp.push(paperId)
    },
    index: { run: async () => {} }
  }
  const queue = new JobQueue(new JobStore(db), handlers)
  return { queue, gaveUp, states: () => queue.list().map(({ state }) => state) }
}

const settle = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)
const lookUp = (queue: JobQueue, paperId: string): void =>
  queue.add('metadata', `Look up ${paperId}`, { paperId })

describe('the job queue', () => {
  it('runs three jobs at a time and forgets finished ones', async () => {
    const finish: (() => void)[] = []
    const { queue, states } = createQueue(() => new Promise((resolve) => finish.push(resolve)))
    queue.start()
    for (const id of ['a', 'b', 'c', 'd']) lookUp(queue, id)
    expect(states().toSorted()).toEqual(['pending', 'running', 'running', 'running'])
    finish[0]()
    await settle()
    expect(states()).toEqual(['running', 'running', 'running'])
  })

  it('keeps one job per piece of work', () => {
    const { queue } = createQueue(() => new Promise(() => {}))
    queue.start()
    lookUp(queue, 'a')
    lookUp(queue, 'a')
    expect(queue.list()).toHaveLength(1)
  })

  it('runs a job once, even when jobs add more work the moment they start', async () => {
    const runs: string[] = []
    const { queue } = createQueue(async (id) => {
      runs.push(id)
      if (!id.endsWith('+')) lookUp(queue, `${id}+`)
    })
    for (const id of ['a', 'b', 'c']) lookUp(queue, id)
    queue.start()
    await settle()
    expect(runs.toSorted()).toEqual(['a', 'a+', 'b', 'b+', 'c', 'c+'])
  })

  it('waits longer each time, then gives up and leaves it to the user', async () => {
    let attempts = 0
    let isOnline = false
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { queue, states, gaveUp } = createQueue(async () => {
      attempts++
      if (!isOnline) throw new RetryLaterError('offline')
    })
    queue.start()
    lookUp(queue, 'a')
    await settle()
    expect(queue.list()).toMatchObject([
      { state: 'waiting', error: 'offline', runAfter: '2026-06-01T10:01:00.000Z' }
    ])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(attempts).toBe(2)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(attempts).toBe(2)
    await vi.advanceTimersByTimeAsync(24 * 3_600_000)
    expect(states()).toEqual(['failed'])
    expect(gaveUp).toEqual(['a'])

    isOnline = true
    queue.retry(queue.list()[0].id)
    await settle()
    expect(queue.list()).toEqual([])
  })

  it('does not retry real failures by itself', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { queue, gaveUp } = createQueue(() => Promise.reject(new Error('broken')))
    queue.start()
    lookUp(queue, 'a')
    await settle()
    expect(queue.list()).toMatchObject([{ state: 'failed', error: 'broken' }])
    expect(gaveUp).toEqual(['a'])
    queue.dismiss(queue.list()[0].id)
    expect(queue.list()).toEqual([])
  })

  it('picks up where it stopped after a restart', async () => {
    const library = createTestLibrary()
    const before = createQueue(() => new Promise(() => {}), library)
    before.queue.start()
    lookUp(before.queue, 'a')
    before.queue.stop()

    const runs: string[] = []
    const after = createQueue(async (id) => void runs.push(id), library)
    after.queue.start()
    await settle()
    expect(runs).toEqual(['a'])
  })

  it('retries waiting jobs at once when the connection is back', async () => {
    let isOnline = false
    const { queue } = createQueue(async () => {
      if (!isOnline) throw new RetryLaterError('offline')
    })
    queue.start()
    lookUp(queue, 'a')
    await settle()
    isOnline = true
    queue.retryWaiting()
    await settle()
    expect(queue.list()).toEqual([])
  })
})
