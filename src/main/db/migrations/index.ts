import type { Migration } from './migration'
import { initial } from './0001-initial'
import { defaults } from './0002-defaults'

export const MIGRATIONS: readonly Migration[] = [initial, defaults]
