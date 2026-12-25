import type {
  Clip,
  Collection,
  CustomField,
  CustomFieldType,
  CustomFieldValue,
  Highlight,
  HighlightKind,
  Link,
  LinkEndType,
  LinkType,
  Matrix,
  Note,
  Paper,
  Person,
  Project,
  QuestionStatus,
  PdfRect,
  ReadThrough,
  ReportTemplate,
  SavedSearch,
  Tag,
  UserTable,
  Venue
} from './entities'
import type { LinkEnd } from './research'
import type { SearchQuery } from './search'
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

export type ProjectPatch = Partial<
  Pick<Project, 'name' | 'description' | 'status' | 'color' | 'deadline'>
>

export type KindPatch = Partial<
  Pick<
    HighlightKind,
    | 'name'
    | 'icon'
    | 'color'
    | 'hint'
    | 'shortcut'
    | 'position'
    | 'isRetired'
    | 'isQuestion'
    | 'showBadge'
  >
>

export type ReadThroughPatch = Partial<
  Pick<ReadThrough, 'name' | 'purpose' | 'depth' | 'takeaway' | 'citeFor' | 'nextSteps'>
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
  'project.create': { input: { name: string }; result: Project }
  'project.update': { input: { id: string; patch: ProjectPatch }; result: Done }
  'project.remove': { input: { id: string }; result: Done }
  'project.setPapers': {
    input: { projectId: string; paperIds: string[]; isMember: boolean }
    result: Done
  }
  'collection.create': { input: { name: string; parentId: string | null }; result: Collection }
  'collection.update': {
    input: { id: string; patch: Partial<Pick<Collection, 'name' | 'parentId'>> }
    result: Done
  }
  'collection.remove': { input: { id: string }; result: Done }
  'collection.setPapers': {
    input: { collectionId: string; paperIds: string[]; isMember: boolean }
    result: Done
  }
  /** Adds a tag to papers or highlights, or takes it off. */
  'tag.set': {
    input: { name: string; target: 'paper' | 'highlight'; ids: string[]; isTagged: boolean }
    result: Done
  }
  'tag.update': { input: { id: string; patch: Partial<Pick<Tag, 'name' | 'color'>> }; result: Done }
  'tag.remove': { input: { id: string }; result: Done }
  'field.create': {
    input: { name: string; type: CustomFieldType; options: string[] }
    result: CustomField
  }
  'field.update': {
    input: { id: string; patch: Partial<Pick<CustomField, 'name' | 'options' | 'position'>> }
    result: Done
  }
  'field.remove': { input: { id: string }; result: Done }
  'field.setValue': {
    input: {
      fieldId: string
      paperIds: string[]
      value: CustomFieldValue | null
      /** The highlight that backs the value up. Left as it is when missing. */
      highlightId?: string | null
    }
    result: Done
  }
  'kind.create': {
    input: Pick<HighlightKind, 'name' | 'icon' | 'color' | 'hint'>
    result: HighlightKind
  }
  'kind.update': { input: { id: string; patch: KindPatch }; result: Done }
  'question.answer': {
    input: {
      highlightId: string
      status: QuestionStatus
      answer?: string | null
      /** The paper or highlight that answers it. Null takes the link away. */
      answeredBy?: { type: LinkEndType; id: string } | null
    }
    result: Highlight
  }
  'readThrough.start': { input: { paperId: string; purpose: string | null }; result: ReadThrough }
  'readThrough.update': { input: { id: string; patch: ReadThroughPatch }; result: Done }
  'note.create': { input: { paperId: string; body: string }; result: Note }
  'note.update': {
    input: { id: string; patch: Partial<Pick<Note, 'title' | 'body'>> }
    result: Done
  }
  'note.remove': { input: { id: string }; result: Done }
  'search.save': { input: { name: string; query: SearchQuery }; result: SavedSearch }
  'search.remove': { input: { id: string }; result: Done }
  'link.create': {
    input: { typeId: string; from: LinkEnd; to: LinkEnd; note?: string }
    result: Link
  }
  'link.update': { input: { id: string; note: string | null }; result: Done }
  'link.remove': { input: { id: string }; result: Done }
  'linkType.create': { input: { name: string; inverseName: string }; result: LinkType }
  'linkType.update': {
    input: { id: string; patch: Partial<Pick<LinkType, 'name' | 'inverseName'>> }
    result: Done
  }
  'linkType.remove': { input: { id: string }; result: Done }
  'matrix.create': { input: Pick<Matrix, 'name' | 'paperSource' | 'columns'>; result: Matrix }
  'matrix.update': {
    input: { id: string; patch: Partial<Pick<Matrix, 'name' | 'paperSource' | 'columns'>> }
    result: Done
  }
  'matrix.remove': { input: { id: string }; result: Done }
  'template.create': { input: Pick<ReportTemplate, 'name' | 'body'>; result: ReportTemplate }
  'template.update': {
    input: { id: string; patch: Partial<Pick<ReportTemplate, 'name' | 'body'>> }
    result: Done
  }
  'template.remove': { input: { id: string }; result: Done }
  'citation.assignKeys': { input: { paperIds: string[] }; result: Done }
  'citation.setKey': { input: { paperId: string; key: string }; result: Done }
  /** Without a highlight, the clip goes to the paper's extra notes. */
  'clip.create': {
    input: {
      fileId: string
      page: number
      rect: PdfRect
      transcription: string
      highlightId: string | null
    }
    result: Clip
  }
  'clip.update': { input: { id: string; transcription: string }; result: Done }
  'clip.file': { input: { id: string; highlightId: string | null; isFiled: boolean }; result: Done }
  'clip.remove': { input: { id: string }; result: Done }
  'notesFile.remove': { input: { id: string }; result: Done }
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
