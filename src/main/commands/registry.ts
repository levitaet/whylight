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
import {
  createCollection,
  createField,
  createProject,
  removeCollection,
  removeField,
  removeProject,
  removeTag,
  setCollectionPapers,
  setFieldValue,
  setProjectPapers,
  setTag,
  updateCollection,
  updateField,
  updateProject,
  updateTag
} from './organize-commands'
import { removePapers, updatePapers } from './paper-commands'
import { mergePeople, mergeVenues, updatePerson, updateVenue } from './profile-commands'
import {
  answerQuestion,
  createKind,
  startReadThrough,
  updateKind,
  updateReadThrough
} from './reading-commands'
import {
  assignCitationKeys,
  createClip,
  createLink,
  createLinkType,
  createMatrix,
  createTemplate,
  fileClip,
  removeClip,
  removeLink,
  removeLinkType,
  removeMatrix,
  removeNotesFile,
  removeTemplate,
  setCitationKey,
  updateClip,
  updateLink,
  updateLinkType,
  updateMatrix,
  updateTemplate
} from './research-commands'
import { createNote, removeNote, removeSearch, saveSearch, updateNote } from './writing-commands'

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
  'project.create': createProject,
  'project.update': updateProject,
  'project.remove': removeProject,
  'project.setPapers': setProjectPapers,
  'collection.create': createCollection,
  'collection.update': updateCollection,
  'collection.remove': removeCollection,
  'collection.setPapers': setCollectionPapers,
  'tag.set': setTag,
  'tag.update': updateTag,
  'tag.remove': removeTag,
  'field.create': createField,
  'field.update': updateField,
  'field.remove': removeField,
  'field.setValue': setFieldValue,
  'kind.create': createKind,
  'kind.update': updateKind,
  'question.answer': answerQuestion,
  'readThrough.start': startReadThrough,
  'readThrough.update': updateReadThrough,
  'note.create': createNote,
  'note.update': updateNote,
  'note.remove': removeNote,
  'search.save': saveSearch,
  'search.remove': removeSearch,
  'link.create': createLink,
  'link.update': updateLink,
  'link.remove': removeLink,
  'linkType.create': createLinkType,
  'linkType.update': updateLinkType,
  'linkType.remove': removeLinkType,
  'matrix.create': createMatrix,
  'matrix.update': updateMatrix,
  'matrix.remove': removeMatrix,
  'template.create': createTemplate,
  'template.update': updateTemplate,
  'template.remove': removeTemplate,
  'citation.assignKeys': assignCitationKeys,
  'citation.setKey': setCitationKey,
  'clip.create': createClip,
  'clip.update': updateClip,
  'clip.file': fileClip,
  'clip.remove': removeClip,
  'notesFile.remove': removeNotesFile,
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
  return bus.execute<CommandInput<N>, CommandResult<N>>(COMMANDS[name], input)
}
