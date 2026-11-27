// SPIKE-03: better-sqlite3 + FTS5 in the Electron main process. Throwaway code.
import { app } from 'electron'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import Database from 'better-sqlite3'

export interface SqliteSpikeResult {
  ok: boolean
  dbPath: string
  sqliteVersion?: string
  fts5Hits?: string[]
  error?: string
}

export function runSqliteSpike(): SqliteSpikeResult {
  const dbPath = join(app.getPath('userData'), 'spike-03.db')
  try {
    const db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    db.exec(`
      DROP TABLE IF EXISTS notes_fts;
      CREATE VIRTUAL TABLE notes_fts USING fts5(body, tokenize = 'unicode61 remove_diacritics 2');
    `)
    const insert = db.prepare('INSERT INTO notes_fts (body) VALUES (?)')
    db.transaction(() => {
      insert.run('Reasons make highlights findable later')
      insert.run('Árbol de decisión sobre anotaciones')
      insert.run('Unrelated sentence about tables')
    })()
    const hits = db
      .prepare('SELECT body FROM notes_fts WHERE notes_fts MATCH ? ORDER BY bm25(notes_fts)')
      .all('highlight* OR arbol') as { body: string }[]
    const { v } = db.prepare('SELECT sqlite_version() AS v').get() as { v: string }
    db.close()
    return { ok: hits.length === 2, dbPath, sqliteVersion: v, fts5Hits: hits.map((h) => h.body) }
  } catch (err) {
    return { ok: false, dbPath, error: String(err) }
  }
}

/** For automated checks of the packaged app: `WHYLIGHT_SPIKE_EXIT=1` writes the result and quits. */
export function runSqliteSpikeAndExitIfRequested(): void {
  if (process.env['WHYLIGHT_SPIKE_EXIT'] !== '1') return
  const result = runSqliteSpike()
  writeFileSync(
    join(app.getPath('userData'), 'spike-03-result.json'),
    JSON.stringify(result, null, 2)
  )
  app.exit(result.ok ? 0 : 1)
}
