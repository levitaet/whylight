import type { Settings } from '../../shared/settings'
import type { SqlRow } from '../db/row-codec'
import { USER_TABLES } from '../db/tables'

/** App state worth keeping, after the user tables it points to. Jobs and derived data stay out. */
const STATE_TABLES = ['settings', 'reading_positions', 'sittings'] as const
const HISTORY_TABLES = ['op_log', 'op_log_rows'] as const

/** In an order where parents come before children. */
export const BACKUP_TABLES = [...USER_TABLES, ...STATE_TABLES, ...HISTORY_TABLES] as const

export type BackupTable = (typeof BACKUP_TABLES)[number]

/** Settings that never enter a backup: this computer's folders, services and plug-ins, and secrets. */
const LOCAL_SETTINGS = [
  'libraryFolder',
  'backupFolder',
  'openAlexKey',
  'grobidUrl',
  'plugins'
] satisfies (keyof Settings)[]

export const isLocalSetting = ({ key }: SqlRow): boolean =>
  (LOCAL_SETTINGS as unknown[]).includes(key)
