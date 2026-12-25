import { DEFAULT_SETTINGS, type Settings } from '../../../shared/settings'
import { toasts } from './toasts.svelte'

const darkSystem = window.matchMedia('(prefers-color-scheme: dark)')

class SettingsState {
  value = $state<Settings>(DEFAULT_SETTINGS)
  isLoaded = $state(false)
  private systemIsDark = $state(darkSystem.matches)

  readonly theme = $derived(
    this.value.theme === 'system' ? (this.systemIsDark ? 'dark' : 'light') : this.value.theme
  )

  async connect(): Promise<void> {
    darkSystem.addEventListener('change', ({ matches }) => (this.systemIsDark = matches))
    window.whylight.on('settingsChanged', (settings) => (this.value = settings))
    this.value = await window.whylight.settings.get()
    this.isLoaded = true
  }

  async update(patch: Partial<Settings>): Promise<void> {
    try {
      await window.whylight.settings.update($state.snapshot(patch) as Partial<Settings>)
    } catch (error) {
      toasts.error(error)
    }
  }
}

export const settings = new SettingsState()
