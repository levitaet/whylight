/** What each kind of background job works on. */
export interface JobPayloads {
  /** Look up a paper's metadata. */
  metadata: { paperId: string }
  /** Extract a PDF's text for search. */
  index: { fileId: string }
}

export type JobType = keyof JobPayloads

/** Waiting jobs try again by themselves. Failed ones need the user. Finished ones are removed. */
export type JobState = 'pending' | 'running' | 'waiting' | 'failed'

export interface Job {
  id: string
  type: JobType
  label: string
  state: JobState
  attempts: number
  /** When a waiting job tries again. */
  runAfter: string
  error: string | null
}
