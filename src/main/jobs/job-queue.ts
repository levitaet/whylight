import type { Job, JobPayloads, JobType } from '../../shared/jobs'
import type { JobStore, StoredJob } from './job-store'

/** Thrown by a job that can't finish now but might later, such as when offline. */
export class RetryLaterError extends Error {}

export interface JobHandler<T extends JobType> {
  run(payload: JobPayloads[T]): Promise<void>
  /** Called when the job has waited too often and now needs the user. */
  onGaveUp?(payload: JobPayloads[T]): void
}

export type JobHandlers = { [T in JobType]: JobHandler<T> }

const CONCURRENCY = 3
const RETRY_MINUTES = [1, 5, 15, 60, 240, 240, 240, 240]

/** Runs background jobs a few at a time. The queue survives restarts. */
export class JobQueue {
  private readonly running = new Set<string>()
  private readonly listeners = new Set<(jobs: Job[]) => void>()
  private timer: NodeJS.Timeout | null = null
  private isStarted = false

  constructor(
    private readonly store: JobStore,
    private readonly handlers: JobHandlers,
    private readonly now: () => Date = () => new Date()
  ) {}

  start(): void {
    this.isStarted = true
    this.store.wakeAll(this.timestamp())
    this.changed()
  }

  /** Nothing new starts after this. Jobs in flight start over next time. */
  stop(): void {
    this.isStarted = false
    if (this.timer) clearTimeout(this.timer)
  }

  /** Does nothing when the same job is already in the queue, even if it failed. */
  add<T extends JobType>(type: T, label: string, payload: JobPayloads[T]): void {
    if (this.store.find(type, payload)) return
    this.store.add(type, label, payload, this.timestamp())
    this.changed()
  }

  /** Like `add`, but wakes the job when it is waiting or failed. */
  request<T extends JobType>(type: T, label: string, payload: JobPayloads[T]): void {
    const existing = this.store.find(type, payload)
    if (existing) this.retry(existing.id)
    else this.add(type, label, payload)
  }

  list(): Job[] {
    return this.store.list().map(({ id, type, label, state, attempts, runAfter, error }) => ({
      id,
      type,
      label,
      state,
      attempts,
      runAfter,
      error
    }))
  }

  /** Runs a failed or waiting job now. */
  retry(id: string): void {
    if (this.running.has(id)) return
    this.store.update(id, {
      state: 'pending',
      attempts: 0,
      error: null,
      runAfter: this.timestamp()
    })
    this.changed()
  }

  dismiss(id: string): void {
    const job = this.store.list().find((other) => other.id === id)
    if (!job || this.running.has(id)) return
    this.store.remove(id)
    this.handlerOf(job.type).onGaveUp?.(JSON.parse(job.payload))
    this.changed()
  }

  /** The connection is back. */
  retryWaiting(): void {
    for (const { id, state } of this.store.list()) if (state === 'waiting') this.retry(id)
  }

  onChange(listener: (jobs: Job[]) => void): void {
    this.listeners.add(listener)
  }

  private changed(): void {
    if (!this.isStarted) return
    this.startDueJobs()
    const jobs = this.list()
    for (const listener of this.listeners) listener(jobs)
  }

  private startDueJobs(): void {
    const now = this.timestamp()
    const jobs = this.store.list()
    const due = jobs.filter(
      ({ state, runAfter }) => state === 'pending' || (state === 'waiting' && runAfter <= now)
    )
    const next = due.slice(0, Math.max(0, CONCURRENCY - this.running.size))
    // All are marked before any runs, because a job can add another job right away.
    for (const { id } of next) {
      this.running.add(id)
      this.store.update(id, { state: 'running' })
    }
    for (const job of next) void this.run(job)
    this.scheduleNext(jobs.filter(({ state, runAfter }) => state === 'waiting' && runAfter > now))
  }

  private async run(job: StoredJob): Promise<void> {
    let failure: unknown
    try {
      await this.handle(job)
    } catch (error) {
      failure = error
    }
    this.running.delete(job.id)
    // The app is closing and the database may be gone. The job starts over next time.
    if (!this.isStarted) return
    if (failure === undefined) this.store.remove(job.id)
    else this.recordFailure(job, failure)
    this.changed()
  }

  private recordFailure(job: StoredJob, failure: unknown): void {
    const error = failure instanceof Error ? failure.message : String(failure)
    const attempts = job.attempts + 1
    const minutes = RETRY_MINUTES[job.attempts]
    if (failure instanceof RetryLaterError && minutes !== undefined) {
      const runAfter = new Date(this.now().getTime() + minutes * 60_000).toISOString()
      this.store.update(job.id, { state: 'waiting', attempts, error, runAfter })
      return
    }
    console.error(`${job.label} failed`, failure)
    this.store.update(job.id, { state: 'failed', attempts, error })
    this.handlerOf(job.type).onGaveUp?.(JSON.parse(job.payload))
  }

  private async handle(job: StoredJob): Promise<void> {
    await this.handlerOf(job.type).run(JSON.parse(job.payload))
  }

  /** The store only holds payloads that `add` checked against the job's type. */
  private handlerOf(type: JobType): JobHandler<JobType> {
    return this.handlers[type] as JobHandler<JobType>
  }

  private scheduleNext(waiting: readonly StoredJob[]): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (waiting.length === 0) return
    const next = Math.min(...waiting.map(({ runAfter }) => Date.parse(runAfter)))
    this.timer = setTimeout(() => this.changed(), Math.max(0, next - this.now().getTime()))
  }

  private timestamp(): string {
    return this.now().toISOString()
  }
}
