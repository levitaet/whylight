import type { CommandInput, CommandName, CommandResult } from '../../../shared/commands'
import type { UndoState } from '../../../shared/api'
import { toasts } from './toasts.svelte'

/** The app-wide undo stack, as seen by the UI. */
class History {
  state = $state<UndoState>({ undo: null, redo: null })

  async connect(): Promise<void> {
    window.whylight.on('dataChanged', ({ undoState }) => (this.state = undoState))
    this.state = await window.whylight.history.state()
  }

  async undo(): Promise<void> {
    const label = await window.whylight.history.undo()
    toasts.show(label ? `Undone: ${label}` : 'Nothing to undo')
  }

  async redo(): Promise<void> {
    const label = await window.whylight.history.redo()
    toasts.show(label ? `Redone: ${label}` : 'Nothing to redo')
  }
}

export const history = new History()

/** Runs a command and reports a failure. Resolves to undefined when it failed. */
export async function run<N extends CommandName>(
  name: N,
  input: CommandInput<N>
): Promise<CommandResult<N> | undefined> {
  try {
    // Reactive proxies can't cross the IPC boundary.
    return await window.whylight.run(name, $state.snapshot(input) as CommandInput<N>)
  } catch (error) {
    toasts.error(error)
    return undefined
  }
}

export const undoAction = { label: 'Undo', run: () => void history.undo() }
