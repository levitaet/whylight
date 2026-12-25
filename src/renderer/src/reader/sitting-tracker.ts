import type { Sitting } from '../../../shared/views'

interface TrackerOptions {
  paperId: string
  readThroughId: string | null
  save: (sitting: Sitting) => void
  now?: () => number
  createId?: () => string
}

/** Reading a page takes minutes without touching anything, so a pause has to be long. */
export const IDLE_AFTER_MS = 5 * 60_000
const SAVE_EVERY_MS = 30_000

interface Current {
  id: string
  startedAt: number
  lastActivityAt: number
  savedAt: number
  firstPage: number
  lastPage: number
}

/** Turns signs of life in the reader into sittings. A long pause ends one and starts the next. */
export class SittingTracker {
  private current: Current | null = null
  private readonly now: () => number
  private readonly createId: () => string

  constructor(private readonly options: TrackerOptions) {
    this.now = options.now ?? Date.now
    this.createId = options.createId ?? (() => crypto.randomUUID())
  }

  activity(page: number): void {
    const now = this.now()
    if (this.current && now - this.current.lastActivityAt > IDLE_AFTER_MS) this.finish()
    this.current ??= {
      id: this.createId(),
      startedAt: now,
      lastActivityAt: now,
      savedAt: now,
      firstPage: page,
      lastPage: page
    }
    const { current } = this
    current.lastActivityAt = now
    current.firstPage = Math.min(current.firstPage, page)
    current.lastPage = Math.max(current.lastPage, page)
    if (now - current.savedAt >= SAVE_EVERY_MS) this.save(current)
  }

  finish(): void {
    if (this.current) this.save(this.current)
    this.current = null
  }

  private save(current: Current): void {
    const { paperId, readThroughId, save } = this.options
    current.savedAt = current.lastActivityAt
    save({
      id: current.id,
      paperId,
      readThroughId,
      startedAt: new Date(current.startedAt).toISOString(),
      endedAt: new Date(current.lastActivityAt).toISOString(),
      activeSeconds: Math.round((current.lastActivityAt - current.startedAt) / 1000),
      firstPage: current.firstPage,
      lastPage: current.lastPage
    })
  }
}
