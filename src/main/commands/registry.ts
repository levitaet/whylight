import type { CommandInput, CommandName, CommandResult } from '../../shared/commands'
import type { Command } from './command'
import type { CommandBus } from './command-bus'
import {
  createHighlight,
  placeHighlight,
  removeHighlights,
  updateHighlight
} from './highlight-commands'
import { restoreFromTrash, restoreVersion } from './history-commands'
import { removePapers, updatePapers } from './paper-commands'

type CommandRegistry = {
  [N in CommandName]: Command<CommandInput<N>, CommandResult<N>>
}

export const COMMANDS: CommandRegistry = {
  'paper.update': updatePapers,
  'paper.remove': removePapers,
  'highlight.create': createHighlight,
  'highlight.update': updateHighlight,
  'highlight.place': placeHighlight,
  'highlight.remove': removeHighlights,
  'trash.restore': restoreFromTrash,
  'history.restoreVersion': restoreVersion
}

export function runByName<N extends CommandName>(
  bus: CommandBus,
  name: N,
  input: CommandInput<N>
): CommandResult<N> {
  if (!Object.hasOwn(COMMANDS, name)) throw new Error(`Unknown command: ${name}`)
  return bus.execute(COMMANDS[name] as Command<CommandInput<N>, CommandResult<N>>, input)
}
