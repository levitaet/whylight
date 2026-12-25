import type { Job, JobState } from '../../../shared/jobs'
import { plural } from '../../../shared/text'
import { toasts } from './toasts.svelte'

/** Background work, as seen by the UI. */
class Jobs {
  all = $state.raw<Job[]>([])
  /** One line for the sidebar, or null when there is nothing to tell. */
  readonly summary = $derived.by(() => {
    const count = (state: JobState): number => this.all.filter((job) => job.state === state).length
    const active = count('running') + count('pending')
    if (active > 0) return `Working on ${plural(active, 'task')}`
    if (count('failed') > 0) return `${plural(count('failed'), 'task')} failed`
    if (count('waiting') > 0) return `${plural(count('waiting'), 'task')} waiting`
    return null
  })

  async connect(): Promise<void> {
    window.whylight.on('jobsChanged', (jobs) => (this.all = jobs))
    window.addEventListener('online', () => void this.call(window.whylight.jobs.retryWaiting()))
    this.all = await window.whylight.jobs.list()
  }

  retry(id: string): Promise<void> {
    return this.call(window.whylight.jobs.retry(id))
  }

  dismiss(id: string): Promise<void> {
    return this.call(window.whylight.jobs.dismiss(id))
  }

  private async call(request: Promise<void>): Promise<void> {
    try {
      await request
    } catch (error) {
      toasts.error(error)
    }
  }
}

export const jobs = new Jobs()
