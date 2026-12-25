import type { AttachSummary, ImportOutcome, ImportProgress } from '../../../shared/import'
import { plural } from '../../../shared/text'
import { undoAction } from './history.svelte'
import { navigation } from './navigation.svelte'
import { toasts } from './toasts.svelte'

type Undecided = Extract<ImportOutcome, { status: 'needs-decision' }>

/** Adds PDFs from anywhere in the app and reports what happened. */
class Importer {
  progress = $state<ImportProgress | null>(null)
  /** Files that might be another version of a paper in the library. */
  undecided = $state<Undecided[]>([])

  connect(): void {
    window.whylight.on('importProgress', (progress) => (this.progress = progress))
  }

  async importChosen(): Promise<void> {
    await this.importPaths(await window.whylight.library.choosePdfs())
  }

  async importDropped(files: FileList): Promise<void> {
    const pdfs = [...files].filter(({ name }) => /\.pdf$/i.test(name))
    if (pdfs.length === 0) toasts.show('Whylight only reads PDF files')
    await this.importPaths(pdfs.map((file) => window.whylight.pathForFile(file)))
  }

  /** Shows the progress of an import until it ends. */
  async track<T>(running: Promise<T>): Promise<T> {
    try {
      return await running
    } finally {
      this.progress = null
    }
  }

  /** For a paper that needs its PDF: the user says which file it is. */
  async attachChosen(paperId: string): Promise<void> {
    const [path] = await window.whylight.library.choosePdfs()
    if (path) await this.attach(paperId, path)
  }

  /** Makes another version the one to read. */
  async switchTo(fileId: string): Promise<void> {
    await this.place(window.whylight.library.switchFile(fileId))
  }

  async decide(choice: 'new-version' | 'separate'): Promise<void> {
    const [current, ...rest] = this.undecided
    this.undecided = rest
    if (choice === 'new-version') {
      await this.attach(current.paperId, current.path)
      return
    }
    try {
      await window.whylight.library.importSeparately(current.path)
      toasts.show(`Added ${current.fileName}`, undoAction)
    } catch (error) {
      toasts.error(error)
    }
  }

  private async importPaths(paths: string[]): Promise<void> {
    if (paths.length === 0) return
    try {
      this.report(await this.track(window.whylight.library.importFiles(paths)))
    } catch (error) {
      toasts.error(error)
    }
  }

  private attach(paperId: string, path: string): Promise<void> {
    return this.place(window.whylight.library.attachTo(paperId, path))
  }

  private async place(request: Promise<AttachSummary>): Promise<void> {
    try {
      toasts.show(describeAttached(await request), undoAction)
    } catch (error) {
      toasts.error(error)
    }
  }

  private report(outcomes: ImportOutcome[]): void {
    this.undecided = [
      ...this.undecided,
      ...outcomes.filter((outcome) => outcome.status === 'needs-decision')
    ]
    const added = outcomes.filter(({ status }) => status === 'added').length
    if (added > 0) toasts.show(`Added ${plural(added, 'paper')}`, undoAction)
    for (const outcome of outcomes) this.reportOne(outcome)
  }

  private reportOne(outcome: ImportOutcome): void {
    const { fileName } = outcome
    switch (outcome.status) {
      case 'already-here': {
        const { paperId } = outcome
        const open = paperId
          ? { label: 'Open', run: () => navigation.go({ name: 'reader', paperId }) }
          : undefined
        toasts.show(`${fileName} is already in your library`, open)
        break
      }
      case 'in-trash':
        toasts.show(`${fileName} is in the trash`, {
          label: 'Open trash',
          run: () => navigation.go({ name: 'trash' })
        })
        break
      case 'reconnected':
        toasts.show(`Found the missing PDF: ${fileName}`)
        break
      case 'attached':
        toasts.show(describeAttached(outcome.summary), undoAction)
        break
      case 'failed':
        toasts.error(`${fileName}: ${outcome.message}`)
        break
    }
  }
}

function describeAttached({ attached, moved, orphaned }: AttachSummary): string {
  const total = attached + moved + orphaned
  if (total === 0) return 'PDF attached'
  const parts = [
    `${attached + moved} of ${plural(total, 'highlight')} placed`,
    moved > 0 && `${moved} in a new spot`,
    orphaned > 0 && `${orphaned} not found`
  ]
  return `PDF attached: ${parts.filter(Boolean).join(', ')}`
}

export const importer = new Importer()
