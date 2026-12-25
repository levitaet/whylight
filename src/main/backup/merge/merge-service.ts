import type { Database } from 'better-sqlite3'
import { readFile } from 'node:fs/promises'
import type { BackupPdf, MergeChoices, MergeResult, MergeSummary } from '../../../shared/backup'
import type { CommandBus } from '../../commands/command-bus'
import type { LibraryFolder } from '../../library/library-folder'
import { unpackArchive } from '../archive'
import { loadArchive } from '../load-archive'
import { copyPdfsIn } from '../pdf-copies'
import { mergeLibrary } from './merge-library'
import { mergeReadingState } from './reading-state'

/** Combines the library with a backup from another computer. */
export class MergeService {
  constructor(
    private readonly db: Database,
    private readonly bus: CommandBus,
    private readonly library: LibraryFolder
  ) {}

  preview(path: string): Promise<MergeSummary> {
    return this.withBackup(path, (theirs) => {
      const { added, changed, conflicts } = this.bus.rehearse(mergeLibrary, this.input(theirs))
      return { added, changed, conflicts }
    })
  }

  merge(path: string, choices: MergeChoices): Promise<MergeResult> {
    return this.withBackup(path, async (theirs) => {
      const input = this.input(theirs, choices)
      const { sameThings, ...summary } = this.bus.execute(mergeLibrary, input)
      mergeReadingState(this.db, theirs, sameThings)
      const { missing } = await copyPdfsIn(path, this.pdfs(), this.library)
      // PDFs that arrived after the command still have to be shown and indexed.
      this.bus.announce(['files'])
      return { ...summary, pdfsMissing: missing }
    })
  }

  private input(
    theirs: Database,
    choices: MergeChoices = {}
  ): Parameters<typeof mergeLibrary.apply>[1] {
    return { theirs, choices, hasFile: (name) => this.library.has(name) }
  }

  private pdfs(): BackupPdf[] {
    const rows = this.db
      .prepare('SELECT sha256, file_name AS fileName FROM files WHERE deleted_at IS NULL')
      .all() as Omit<BackupPdf, 'included'>[]
    return rows.map((row) => ({ ...row, included: true }))
  }

  private async withBackup<T>(path: string, use: (theirs: Database) => T | Promise<T>): Promise<T> {
    const theirs = loadArchive(unpackArchive(await readFile(path)))
    try {
      return await use(theirs)
    } finally {
      theirs.close()
    }
  }
}
