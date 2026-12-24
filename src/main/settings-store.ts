import type { Database } from 'better-sqlite3'
import { DEFAULT_SETTINGS, type Settings } from '../shared/settings'

/** Preferences are app state, not undoable (docs/decisions/0002-user-data-and-app-state.md). */
export class SettingsStore {
  private readonly listeners = new Set<(settings: Settings) => void>()

  constructor(private readonly db: Database) {}

  get(): Settings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as {
      key: string
      value: string
    }[]
    const saved = Object.fromEntries(rows.map(({ key, value }) => [key, JSON.parse(value)]))
    return { ...DEFAULT_SETTINGS, ...saved }
  }

  update(patch: Partial<Settings>): Settings {
    const save = this.db.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`
    )
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(patch)) {
        if (!Object.hasOwn(DEFAULT_SETTINGS, key)) throw new Error(`Unknown setting: ${key}`)
        save.run(key, JSON.stringify(value))
      }
    })()
    const settings = this.get()
    for (const listener of this.listeners) listener(settings)
    return settings
  }

  onChange(listener: (settings: Settings) => void): void {
    this.listeners.add(listener)
  }
}
