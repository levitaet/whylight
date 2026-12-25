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
import { editMetadata, keepMetadataEmpty, lockField } from './metadata-commands'
import { removePapers, updatePapers } from './paper-commands'
import { mergePeople, mergeVenues, updatePerson, updateVenue } from './profile-commands'

type CommandRegistry = {
  [N in CommandName]: Command<CommandInput<N>, CommandResult<N>>
}

export const COMMANDS: CommandRegistry = {
  'paper.update': updatePapers,
  'paper.remove': removePapers,
  'metadata.edit': editMetadata,
  'metadata.lock': lockField,
  'metadata.keepEmpty': keepMetadataEmpty,
  'person.update': updatePerson,
  'person.merge': mergePeople,
  'venue.update': updateVenue,
  'venue.merge': mergeVenues,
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
