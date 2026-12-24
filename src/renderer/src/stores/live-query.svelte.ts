import type { UserTable } from '../../../shared/entities'
import { toasts } from './toasts.svelte'

/**
 * Data that follows the database: loads now, again when its inputs change, and again whenever a
 * command (or undo) touches one of `tables`. Create it while a component initializes.
 */
export class LiveQuery<T> {
  value = $state.raw<T>() as T
  loaded = $state(false)
  private latest = 0

  constructor(
    private readonly load: () => Promise<T>,
    tables: UserTable[],
    initial: T
  ) {
    this.value = initial
    $effect(() => {
      void this.refresh()
    })
    $effect(() =>
      window.whylight.on('dataChanged', (change) => {
        if (change.tables.some((table) => tables.includes(table))) void this.refresh()
      })
    )
  }

  async refresh(): Promise<void> {
    const request = ++this.latest
    try {
      const value = await this.load()
      // An older, slower answer must not replace a newer one.
      if (request !== this.latest) return
      this.value = value
      this.loaded = true
    } catch (error) {
      toasts.error(error)
    }
  }
}
