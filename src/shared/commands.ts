import type { Highlight, Paper, Person, UserTable, Venue } from './entities'
import type { BibValues, LockableField } from './metadata'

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

export interface AuthorEntry {
  /** Null to find or add the person by name. */
  personId: string | null
  /** As printed on the paper. */
  name: string
  affiliation: string | null
  isCorresponding: boolean
  isEqualContribution: boolean
}

export type PersonPatch = Partial<
  Pick<Person, 'name' | 'familyName' | 'orcid' | 'dblpId' | 'homepage' | 'affiliation' | 'notes'>
>

export type VenuePatch = Partial<
  Pick<
    Venue,
    'name' | 'abbreviation' | 'type' | 'publisher' | 'issn' | 'website' | 'rank' | 'notes'
  >
>

type Done = null

/** Every command the renderer can run: its input and what it returns. */
export interface CommandMap {
  'paper.update': { input: { ids: string[]; patch: PaperPatch }; result: Done }
  'paper.remove': { input: { ids: string[] }; result: Done }
  /** Only what changed. Changed fields get locked. */
  'metadata.edit': {
    input: { paperId: string; values?: BibValues; authors?: AuthorEntry[]; venue?: string | null }
    result: Done
  }
  'metadata.lock': {
    input: { paperId: string; field: LockableField; locked: boolean }
    result: Done
  }
  'metadata.keepEmpty': { input: { paperId: string }; result: Done }
  'person.update': { input: { id: string; patch: PersonPatch }; result: Done }
  'person.merge': { input: { keepId: string; mergeId: string }; result: Done }
  'venue.update': { input: { id: string; patch: VenuePatch }; result: Done }
  'venue.merge': { input: { keepId: string; mergeId: string }; result: Done }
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
