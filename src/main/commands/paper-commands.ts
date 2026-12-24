import type { CommandInput } from '../../shared/commands'
import { plural } from '../../shared/text'
import type { Command } from './command'
import { pick } from './pick'

const EDITABLE = [
  'status',
  'statusReason',
  'depth',
  'importance',
  'keepCopy',
  'foundVia',
  'recommendedBy',
  'whyNow',
  'historicalContext',
  'authorOrder',
  'citationKey'
] as const

export const updatePapers: Command<CommandInput<'paper.update'>, null> = {
  name: 'paper.update',
  label: ({ ids }) => `Edit ${plural(ids.length, 'paper')}`,
  apply({ rows }, { ids, patch }) {
    for (const id of ids) rows.update('papers', id, pick(patch, EDITABLE))
    return null
  }
}

export const removePapers: Command<CommandInput<'paper.remove'>, null> = {
  name: 'paper.remove',
  label: ({ ids }) => `Delete ${plural(ids.length, 'paper')}`,
  apply({ rows }, { ids }) {
    for (const id of ids) rows.remove('papers', id)
    return null
  }
}
