import type { Database } from 'better-sqlite3'

export interface Migration {
  /** Consecutive, starting at 1. Never edit a migration that has shipped: add a new one. */
  version: number
  name: string
  up(db: Database): void
}
