/** What happened to a paper's highlights when it got another PDF. */
export interface AttachSummary {
  attached: number
  moved: number
  orphaned: number
}

/** What happened to one dropped file. */
export type ImportOutcome = { path: string; fileName: string } & (
  | { status: 'added'; paperId: string }
  | { status: 'already-here'; paperId: string | null }
  | { status: 'in-trash'; paperId: string }
  /** The paper was waiting for its PDF, and this is it. */
  | { status: 'reconnected'; paperId: string }
  | { status: 'attached'; paperId: string; summary: AttachSummary }
  /** Probably another version of a paper in the library: the user decides. */
  | { status: 'needs-decision'; paperId: string; paperTitle: string }
  | { status: 'failed'; message: string }
)

export interface ImportProgress {
  done: number
  total: number
}
