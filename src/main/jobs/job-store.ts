import type { Database } from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { Job, JobPayloads, JobType } from '../../shared/jobs'

export interface StoredJob extends Job {
  /** JSON, so equal payloads are equal text. */
  payload: string
}

const COLUMNS = 'id, type, label, payload, state, attempts, run_after AS runAfter, error'

/** The queue on disk. App state: jobs are not undoable. */
export class JobStore {
  constructor(private readonly db: Database) {}

  list(): StoredJob[] {
    return this.db
      .prepare(`SELECT ${COLUMNS} FROM jobs ORDER BY created_at, id`)
      .all() as StoredJob[]
  }

  find<T extends JobType>(type: T, payload: JobPayloads[T]): StoredJob | null {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM jobs WHERE type = ? AND payload = ?`)
      .get(type, JSON.stringify(payload))
    return (row as StoredJob | undefined) ?? null
  }

  add<T extends JobType>(type: T, label: string, payload: JobPayloads[T], now: string): void {
    this.db
      .prepare(
        `INSERT INTO jobs (id, type, label, payload, state, run_after, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)`
      )
      .run(randomUUID(), type, label, JSON.stringify(payload), now, now, now)
  }

  update(id: string, patch: Partial<Pick<Job, 'state' | 'attempts' | 'runAfter' | 'error'>>): void {
    const job = this.db.prepare(`SELECT ${COLUMNS} FROM jobs WHERE id = ?`).get(id) as
      StoredJob | undefined
    if (!job) return
    const { state, attempts, runAfter, error } = { ...job, ...patch }
    this.db
      .prepare(
        `UPDATE jobs SET state = ?, attempts = ?, run_after = ?, error = ?, updated_at = ? WHERE id = ?`
      )
      .run(state, attempts, runAfter, error, new Date().toISOString(), id)
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM jobs WHERE id = ?').run(id)
  }

  /** Jobs that were running when the app closed, and ones that waited, start over. */
  wakeAll(now: string): void {
    this.db
      .prepare(
        `UPDATE jobs SET state = 'pending', run_after = ? WHERE state IN ('running', 'waiting')`
      )
      .run(now)
  }
}
