import type { Database } from 'better-sqlite3'
import { PAPER_TITLE } from '../db/queries/papers'
import type { LibraryFolder } from '../library/library-folder'
import type { PageTextStore } from '../library/page-text-store'
import type { SettingsStore } from '../settings-store'
import type { LookupStatus } from '../metadata/lookup-status'
import type { JobQueue } from './job-queue'

interface PendingWorkDependencies {
  db: Database
  queue: JobQueue
  pageTexts: PageTextStore
  folder: LibraryFolder
  settings: SettingsStore
  status: LookupStatus
}

/**
 * Works out from the library what still has to be done, instead of trusting every import, redo and
 * restore to ask for it.
 */
export class PendingWork {
  constructor(private readonly deps: PendingWorkDependencies) {}

  /** Safe to call at any time: jobs already in the queue aren't added twice. */
  enqueue(): void {
    const { db, queue, pageTexts, folder, settings } = this.deps
    for (const { id, fileName, originalName } of pageTexts.missing()) {
      if (folder.has(fileName)) queue.add('index', `Index ${originalName}`, { fileId: id })
    }
    if (!settings.get().lookUpAutomatically) return
    const papers = db
      .prepare(`SELECT id FROM papers WHERE metadata_state = 'pending' AND deleted_at IS NULL`)
      .pluck()
      .all() as string[]
    for (const id of papers) queue.add('metadata', this.lookupLabel(id), { paperId: id })
  }

  /** The user asked for it, so it runs even when automatic lookups are off. */
  lookUpNow(paperId: string): void {
    this.deps.queue.request('metadata', this.lookupLabel(paperId), { paperId })
    this.deps.status.set(paperId, 'pending')
  }

  private lookupLabel(paperId: string): string {
    const title = this.deps.db
      .prepare(`SELECT ${PAPER_TITLE} FROM papers p WHERE p.id = ?`)
      .pluck()
      .get(paperId)
    return `Look up ${title}`
  }
}
