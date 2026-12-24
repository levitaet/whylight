import type { CommandInput, CommandName, CommandResult } from './commands'
import type { UserTable } from './entities'
import type { Settings } from './settings'

export interface UndoState {
  /** Label of the next change to undo or redo, or null when there is none. */
  undo: string | null
  redo: string | null
}

export interface DataChange {
  tables: UserTable[]
  undoState: UndoState
}

export interface AppInfo {
  version: string
  dataFolder: string
  libraryFolder: string
}

/** Reads and services, grouped by domain. Writes go through `run`. */
export interface WhylightServices {
  app: {
    info(): Promise<AppInfo>
  }
  history: {
    undo(): Promise<string | null>
    redo(): Promise<string | null>
    state(): Promise<UndoState>
  }
  settings: {
    get(): Promise<Settings>
    update(patch: Partial<Settings>): Promise<Settings>
  }
}

/** Messages main pushes to the renderer. */
export interface WhylightEvents {
  dataChanged: DataChange
  settingsChanged: Settings
}

export interface WhylightApi extends WhylightServices {
  /** Runs an undoable command. */
  run<N extends CommandName>(name: N, input: CommandInput<N>): Promise<CommandResult<N>>
  on<E extends keyof WhylightEvents>(
    event: E,
    listener: (payload: WhylightEvents[E]) => void
  ): () => void
}

type MethodNames = {
  [Service in keyof WhylightServices]: Record<keyof WhylightServices[Service], true>
}

/** Runtime list of the methods above. The type makes a missing or extra name a compile error. */
export const SERVICE_METHODS: MethodNames = {
  app: { info: true },
  history: { undo: true, redo: true, state: true },
  settings: { get: true, update: true }
}

export const COMMAND_CHANNEL = 'command:run'
export const serviceChannel = (service: string, method: string): string => `${service}:${method}`
export const eventChannel = (event: string): string => `event:${event}`

/** Errors are sent as data, because Electron rewrites the message of anything a handler throws. */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; message: string }
