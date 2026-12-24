import type { Highlight, Paper, UserTable } from './entities'

/** Bookkeeping fields of a paper. Bibliographic fields have their own command, which locks them. */
export type PaperPatch = Partial<
  Pick<
    Paper,
    | 'status'
    | 'statusReason'
    | 'depth'
    | 'importance'
    | 'keepCopy'
    | 'foundVia'
    | 'recommendedBy'
    | 'whyNow'
    | 'historicalContext'
    | 'authorOrder'
    | 'citationKey'
  >
>

export type NewHighlight = Pick<
  Highlight,
  'fileId' | 'kindId' | 'type' | 'anchors' | 'quoteExact' | 'quotePrefix' | 'quoteSuffix'
> &
  Partial<Pick<Highlight, 'reason'>>

export type HighlightPatch = Partial<
  Pick<
    Highlight,
    'kindId' | 'reason' | 'paraphrase' | 'transcription' | 'color' | 'importance' | 'readThroughId'
  >
>

/** New position for a highlight: a changed range, or an orphan attached to new text. */
export type HighlightPlacement = Pick<
  Highlight,
  'anchors' | 'quoteExact' | 'quotePrefix' | 'quoteSuffix'
>

type Done = null

/** Every command the renderer can run: its input and what it returns. */
export interface CommandMap {
  'paper.update': { input: { ids: string[]; patch: PaperPatch }; result: Done }
  'paper.remove': { input: { ids: string[] }; result: Done }
  'highlight.create': { input: NewHighlight; result: Highlight }
  'highlight.update': { input: { id: string; patch: HighlightPatch }; result: Highlight }
  'highlight.place': { input: { id: string } & HighlightPlacement; result: Highlight }
  'highlight.remove': { input: { ids: string[] }; result: Done }
  'trash.restore': { input: { items: { table: UserTable; id: string }[] }; result: Done }
  'history.restoreVersion': { input: { table: UserTable; id: string; seq: number }; result: Done }
}

export type CommandName = keyof CommandMap
export type CommandInput<N extends CommandName> = CommandMap[N]['input']
export type CommandResult<N extends CommandName> = CommandMap[N]['result']
