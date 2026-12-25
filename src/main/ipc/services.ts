import type { Database } from 'better-sqlite3'
import { readFile } from 'node:fs/promises'
import type { CommandBus } from '../commands/command-bus'
import type { BackupService } from '../backup/backup-service'
import type { MergeService } from '../backup/merge/merge-service'
import {
  listHighlightExtras,
  listHighlightKinds,
  listHighlights,
  listProjectHighlights
} from '../db/queries/highlights'
import { getFile, listClips } from '../db/queries/clips'
import { getProjectGraph, listLinks, listLinkTypes } from '../db/queries/links'
import { getMatrix, listMatrices } from '../db/queries/matrix'
import { itemHistory } from '../db/queries/history'
import {
  getMemberships,
  getPaperExtras,
  getProject,
  listCollections,
  listCustomFields,
  listProjects,
  listReportTemplates,
  listSavedSearches,
  listTags
} from '../db/queries/organize'
import { getPaper, listPapers } from '../db/queries/papers'
import { getPerson, getVenue, listPeople, listVenues } from '../db/queries/profiles'
import { listTrash } from '../db/queries/trash'
import type { Dialogs } from '../dialogs'
import type { ExportService } from '../export/export-service'
import type { JobQueue } from '../jobs/job-queue'
import type { PendingWork } from '../jobs/pending-work'
import type { ImportService } from '../library/import-service'
import type { LibraryFolder } from '../library/library-folder'
import type { Relinker } from '../library/relinker'
import type { Grobid } from '../metadata/grobid'
import type { MetadataService } from '../metadata/metadata-service'
import type { PluginService } from '../plugins/plugin-service'
import type { ReadingPositionStore } from '../reading-position-store'
import type { SearchService } from '../search/search-service'
import type { SittingStore } from '../sitting-store'
import type { SettingsStore } from '../settings-store'
import type { ZoteroImporter } from '../zotero/zotero-importer'
import type { AppInfo } from '../../shared/api'
import type { ImportProgress } from '../../shared/import'
import type { ServiceHandlers } from './register'

export interface ServiceDependencies {
  db: Database
  bus: CommandBus
  settings: SettingsStore
  folder: LibraryFolder
  importer: ImportService
  relinker: Relinker
  metadata: MetadataService
  grobid: Grobid
  queue: JobQueue
  pendingWork: PendingWork
  positions: ReadingPositionStore
  sittings: SittingStore
  search: SearchService
  exporter: ExportService
  plugins: PluginService
  backups: BackupService
  merger: MergeService
  zotero: ZoteroImporter
  /** Where Zotero keeps its data unless told otherwise. */
  zoteroFolder: string
  dialogs: Dialogs
  appInfo: () => AppInfo
  backupFolder: () => string
  onImportProgress: (progress: ImportProgress) => void
}

/** Maps the API contract to the code that does the work. No logic of its own belongs here. */
export function createServices(deps: ServiceDependencies): ServiceHandlers {
  const { db, bus, settings, folder, importer, relinker, positions, backups, dialogs } = deps
  const { metadata, queue, pendingWork, search, sittings, exporter, plugins } = deps
  const isMissing = (fileName: string): boolean => !folder.has(fileName)
  const pathOfFile = (fileId: string): string => {
    const fileName = db.prepare('SELECT file_name FROM files WHERE id = ?').pluck().get(fileId)
    if (typeof fileName !== 'string') throw new Error('This PDF is no longer in the library')
    return folder.pathOf(fileName)
  }

  return {
    app: {
      info: deps.appInfo,
      chooseFolder: (title) => dialogs.chooseFolder(title)
    },
    library: {
      list: () => listPapers(db, isMissing),
      get: (paperId) => getPaper(db, paperId, isMissing),
      choosePdfs: () => dialogs.choosePdfs(),
      importFiles: (paths) => importer.importFiles(paths, deps.onImportProgress),
      importSeparately: (path) => importer.importSeparately(path),
      attachTo: (paperId, path) => importer.attachTo(paperId, path),
      switchFile: (fileId) => relinker.switchTo(fileId),
      async attachNotes(paperId) {
        const path = await dialogs.chooseNotes()
        return path ? importer.attachNotes(paperId, path) : null
      },
      file: (fileId) => getFile(db, fileId),
      readPdf: (fileId) => readFile(pathOfFile(fileId)),
      showInFolder: (fileId) => dialogs.showInFolder(pathOfFile(fileId))
    },
    metadata: {
      lookUp: (paperId) => pendingWork.lookUpNow(paperId),
      search: (paperId, title) => metadata.search(paperId, title),
      choose: (paperId, source, externalId) => metadata.choose(paperId, source, externalId),
      useIdentifier: (paperId, text) => metadata.useIdentifier(paperId, text),
      alternatives: (paperId) => metadata.alternatives(paperId),
      testGrobid: (address) => deps.grobid.isAlive(address)
    },
    profiles: {
      people: () => listPeople(db),
      person: (id) => getPerson(db, id),
      venues: () => listVenues(db),
      venue: (id) => getVenue(db, id)
    },
    jobs: {
      list: () => queue.list(),
      retry: (id) => queue.retry(id),
      dismiss: (id) => queue.dismiss(id),
      retryWaiting: () => queue.retryWaiting()
    },
    highlights: {
      list: (paperId) => listHighlights(db, paperId),
      kinds: () => listHighlightKinds(db),
      extras: (paperId) => listHighlightExtras(db, paperId),
      ofProject: (projectId) => listProjectHighlights(db, projectId)
    },
    organize: {
      projects: () => listProjects(db),
      project: (id) => getProject(db, id),
      collections: () => listCollections(db),
      tags: () => listTags(db),
      fields: () => listCustomFields(db),
      memberships: (paperIds) => getMemberships(db, paperIds),
      paperExtras: (paperId) => getPaperExtras(db, paperId)
    },
    search: {
      query: (query, limit) => search.search(query, limit),
      hitsOf: (query, paperId) => search.hitsOf(query, paperId),
      random: (query) => search.random(query),
      saved: () => listSavedSearches(db)
    },
    reading: {
      position: (fileId) => positions.get(fileId),
      savePosition: (fileId, position) => positions.save(fileId, position),
      saveSitting: (sitting) => sittings.save(sitting),
      sittings: (paperId) => sittings.list(paperId)
    },
    research: {
      links: (paperId) => listLinks(db, paperId),
      linkTypes: () => listLinkTypes(db),
      projectGraph: (projectId) => getProjectGraph(db, projectId),
      matrices: () => listMatrices(db),
      matrix: (id) => getMatrix(db, id, (query) => search.paperIds(query)),
      clips: (paperId) => listClips(db, paperId),
      templates: () => listReportTemplates(db)
    },
    exports: {
      previewReport: (paperId, templateId) => exporter.previewReport(paperId, templateId),
      saveReport: (options) => exporter.saveReport(options),
      bibtex: (paperIds) => exporter.bibtex(paperIds),
      saveBibtex: (paperIds, name) => exporter.saveBibtex(paperIds, name),
      saveMatrix: (matrixId) => exporter.saveMatrix(matrixId),
      saveWith: (exporterInfo, paperIds, name) => exporter.saveWith(exporterInfo, paperIds, name)
    },
    plugins: {
      list: () => plugins.list(),
      exporters: () => plugins.exporters(),
      turnOn: (id, allowed) => plugins.turnOn(id, allowed),
      turnOff: (id) => plugins.turnOff(id),
      openFolder: () => dialogs.openFolder(plugins.folderPath())
    },
    trash: {
      list: () => listTrash(db)
    },
    backup: {
      create: () => backups.createIn(deps.backupFolder(), settings.get().pdfBackupMode),
      async choose() {
        const path = await dialogs.chooseBackup(deps.backupFolder())
        return path ? backups.preview(path) : null
      },
      async restore(path) {
        const result = await backups.replaceWith(path)
        bus.announceReplacement()
        return result
      },
      previewMerge: (path) => deps.merger.preview(path),
      merge: (path, choices) => deps.merger.merge(path, choices)
    },
    zotero: {
      async choose() {
        const path = await dialogs.chooseFolder('Your Zotero data folder', deps.zoteroFolder)
        return path ? deps.zotero.preview(path) : null
      },
      import: (path, kinds) => deps.zotero.import(path, kinds, deps.onImportProgress)
    },
    history: {
      undo: () => bus.undo(),
      redo: () => bus.redo(),
      state: () => bus.undoState(),
      ofItem: (table, id) => itemHistory(db, table, id)
    },
    settings: {
      get: () => settings.get(),
      update: (patch) => settings.update(patch)
    }
  }
}
