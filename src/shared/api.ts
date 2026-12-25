import type { CommandInput, CommandName, CommandResult } from './commands'
import type { ZoteroKinds, ZoteroPreview, ZoteroResult } from './zotero'
import type {
  BackupResult,
  MergeChoices,
  MergeResult,
  MergeSummary,
  RestorePreview,
  RestoreResult
} from './backup'
import type {
  CustomField,
  Highlight,
  HighlightKind,
  LibraryFile,
  LinkType,
  Matrix,
  ReportTemplate,
  Project,
  SavedSearch,
  UserTable
} from './entities'
import type { AttachSummary, ImportOutcome, ImportProgress } from './import'
import type { Job } from './jobs'
import type { CandidateList, FieldAlternative, SourceId } from './metadata'
import type { ClipView, LinkView, MatrixView, PaperGraph, ReportOptions } from './research'
import type { PluginExporter, PluginPermissions, PluginView } from './plugins'
import type { SearchHit, SearchQuery, SearchResults } from './search'
import type { Settings } from './settings'
import type {
  CollectionSummary,
  HighlightExtras,
  HighlightInPaper,
  HistoryEntry,
  Memberships,
  PaperDetail,
  PaperExtras,
  PaperSummary,
  PersonDetail,
  PersonSummary,
  ProjectSummary,
  ReadingPosition,
  Sitting,
  TagSummary,
  TrashItem,
  VenueDetail,
  VenueSummary
} from './views'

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
  backupFolder: string
  /** The service that seems to sync the live database, which could damage it. */
  dataSyncedBy: string | null
}

/** Reads and services, grouped by domain. Writes go through `run`. */
export interface WhylightServices {
  app: {
    info(): Promise<AppInfo>
    /** Asks for a folder. Null when the user cancels. */
    chooseFolder(title: string): Promise<string | null>
  }
  library: {
    list(): Promise<PaperSummary[]>
    get(paperId: string): Promise<PaperDetail>
    /** Asks for PDFs. Empty when the user cancels. */
    choosePdfs(): Promise<string[]>
    importFiles(paths: string[]): Promise<ImportOutcome[]>
    importSeparately(path: string): Promise<string>
    attachTo(paperId: string, path: string): Promise<AttachSummary>
    switchFile(fileId: string): Promise<AttachSummary>
    /** Asks for a PDF of handwritten notes and adds it. Null when the user cancels. */
    attachNotes(paperId: string): Promise<LibraryFile | null>
    file(fileId: string): Promise<LibraryFile>
    readPdf(fileId: string): Promise<Uint8Array>
    showInFolder(fileId: string): Promise<void>
  }
  metadata: {
    /** Queues a lookup, also when an earlier one failed. */
    lookUp(paperId: string): Promise<void>
    /** Matches by title: the paper's own, or the one given. */
    search(paperId: string, title?: string): Promise<CandidateList>
    choose(paperId: string, source: SourceId, externalId: string): Promise<void>
    /** Takes a DOI, an arXiv id or a URL with either. False when no source knows it. */
    useIdentifier(paperId: string, text: string): Promise<boolean>
    /** Other values the sources gave, from their saved answers. */
    alternatives(paperId: string): Promise<FieldAlternative[]>
    /** Whether GROBID answers at an address. */
    testGrobid(address: string): Promise<boolean>
  }
  profiles: {
    people(): Promise<PersonSummary[]>
    person(id: string): Promise<PersonDetail>
    venues(): Promise<VenueSummary[]>
    venue(id: string): Promise<VenueDetail>
  }
  jobs: {
    list(): Promise<Job[]>
    retry(id: string): Promise<void>
    dismiss(id: string): Promise<void>
    /** For when the connection is back. */
    retryWaiting(): Promise<void>
  }
  highlights: {
    list(paperId: string): Promise<Highlight[]>
    kinds(): Promise<HighlightKind[]>
    /** Tags and answers, by highlight id. */
    extras(paperId: string): Promise<Record<string, HighlightExtras>>
    ofProject(projectId: string): Promise<HighlightInPaper[]>
  }
  organize: {
    projects(): Promise<ProjectSummary[]>
    project(id: string): Promise<{ project: Project; paperIds: string[] }>
    collections(): Promise<CollectionSummary[]>
    tags(): Promise<TagSummary[]>
    fields(): Promise<CustomField[]>
    /** Which projects, collections and tags these papers have. */
    memberships(paperIds: string[]): Promise<Memberships>
    paperExtras(paperId: string): Promise<PaperExtras>
  }
  search: {
    query(query: SearchQuery, limit?: number): Promise<SearchResults>
    hitsOf(query: SearchQuery, paperId: string): Promise<SearchHit[]>
    /** Null when the results have no highlights. */
    random(query: SearchQuery): Promise<{ paperId: string; highlightId: string } | null>
    saved(): Promise<SavedSearch[]>
  }
  reading: {
    position(fileId: string): Promise<ReadingPosition | null>
    savePosition(fileId: string, position: ReadingPosition): Promise<void>
    saveSitting(sitting: Sitting): Promise<void>
    sittings(paperId: string): Promise<Sitting[]>
  }
  research: {
    links(paperId: string): Promise<LinkView[]>
    linkTypes(): Promise<LinkType[]>
    projectGraph(projectId: string): Promise<PaperGraph>
    matrices(): Promise<Matrix[]>
    matrix(id: string): Promise<MatrixView>
    clips(paperId: string): Promise<ClipView[]>
    templates(): Promise<ReportTemplate[]>
  }
  /** Each `save` asks where, and resolves to the path, or null when the user cancels. */
  exports: {
    previewReport(paperId: string, templateId: string): Promise<string>
    saveReport(options: ReportOptions): Promise<string | null>
    bibtex(paperIds: string[]): Promise<string>
    saveBibtex(paperIds: string[], name: string): Promise<string | null>
    saveMatrix(matrixId: string): Promise<string | null>
    saveWith(
      exporter: Pick<PluginExporter, 'pluginId' | 'id'>,
      paperIds: string[],
      name: string
    ): Promise<string | null>
  }
  plugins: {
    /** Reads the plug-ins folder again. */
    list(): Promise<PluginView[]>
    /** What the plug-ins that are on can export. */
    exporters(): Promise<PluginExporter[]>
    /** Fails if the plug-in now asks for more than `allowed`. */
    turnOn(id: string, allowed: PluginPermissions): Promise<void>
    turnOff(id: string): Promise<void>
    openFolder(): Promise<void>
  }
  trash: {
    list(): Promise<TrashItem[]>
  }
  backup: {
    create(): Promise<BackupResult>
    /** Asks for a backup file and previews it. Null when the user cancels. */
    choose(): Promise<RestorePreview | null>
    restore(path: string): Promise<RestoreResult>
    /** Says what merging would do. Changes nothing. */
    previewMerge(path: string): Promise<MergeSummary>
    merge(path: string, choices: MergeChoices): Promise<MergeResult>
  }
  zotero: {
    /** Asks for a Zotero data folder and says what is in it. Null when the user cancels. */
    choose(): Promise<ZoteroPreview | null>
    import(folder: string, kinds: ZoteroKinds): Promise<ZoteroResult>
  }
  history: {
    undo(): Promise<string | null>
    redo(): Promise<string | null>
    state(): Promise<UndoState>
    ofItem(table: UserTable, id: string): Promise<HistoryEntry[]>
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
  importProgress: ImportProgress
  jobsChanged: Job[]
}

export interface WhylightApi extends WhylightServices {
  /** Runs an undoable command. */
  run<N extends CommandName>(name: N, input: CommandInput<N>): Promise<CommandResult<N>>
  /** Where a dropped file is on disk. */
  pathForFile(file: File): string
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
  app: { info: true, chooseFolder: true },
  library: {
    list: true,
    get: true,
    choosePdfs: true,
    importFiles: true,
    importSeparately: true,
    attachTo: true,
    switchFile: true,
    attachNotes: true,
    file: true,
    readPdf: true,
    showInFolder: true
  },
  metadata: {
    lookUp: true,
    search: true,
    choose: true,
    useIdentifier: true,
    alternatives: true,
    testGrobid: true
  },
  profiles: { people: true, person: true, venues: true, venue: true },
  jobs: { list: true, retry: true, dismiss: true, retryWaiting: true },
  highlights: { list: true, kinds: true, extras: true, ofProject: true },
  organize: {
    projects: true,
    project: true,
    collections: true,
    tags: true,
    fields: true,
    memberships: true,
    paperExtras: true
  },
  search: { query: true, hitsOf: true, random: true, saved: true },
  reading: { position: true, savePosition: true, saveSitting: true, sittings: true },
  research: {
    links: true,
    linkTypes: true,
    projectGraph: true,
    matrices: true,
    matrix: true,
    clips: true,
    templates: true
  },
  exports: {
    previewReport: true,
    saveReport: true,
    bibtex: true,
    saveBibtex: true,
    saveMatrix: true,
    saveWith: true
  },
  plugins: { list: true, exporters: true, turnOn: true, turnOff: true, openFolder: true },
  trash: { list: true },
  backup: { create: true, choose: true, restore: true, previewMerge: true, merge: true },
  zotero: { choose: true, import: true },
  history: { undo: true, redo: true, state: true, ofItem: true },
  settings: { get: true, update: true }
}

export const COMMAND_CHANNEL = 'command:run'
export const serviceChannel = (service: string, method: string): string => `${service}:${method}`
export const eventChannel = (event: string): string => `event:${event}`

/** Errors are sent as data, because Electron rewrites the message of anything a handler throws. */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; message: string }
