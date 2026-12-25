import type { CommandBus } from '../commands/command-bus'
import type { Database } from 'better-sqlite3'
import type { MetadataState } from '../../shared/entities'

/**
 * How a paper's lookup is going. Not the user's work, so it isn't a command: Ctrl+Z should never undo
 * "nothing was found" (docs/decisions/0002-user-data-and-app-state.md).
 */
export class LookupStatus {
  constructor(
    private readonly db: Database,
    private readonly bus: Pick<CommandBus, 'announce'>
  ) {}

  set(paperId: string, state: Exclude<MetadataState, 'found' | 'kept_empty'>): void {
    this.db.prepare('UPDATE papers SET metadata_state = ? WHERE id = ?').run(state, paperId)
    this.bus.announce(['papers'])
  }
}
