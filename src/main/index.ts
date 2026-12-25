import { app, BrowserWindow, dialog, net } from 'electron'
import type { Database } from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { resolveAppPaths } from './app-paths'
import { AutoBackup } from './backup/auto-backup'
import { BackupService } from './backup/backup-service'
import { MergeService } from './backup/merge/merge-service'
import { fileTimestamp } from './backup/file-timestamp'
import { syncServiceOf } from './backup/synced-folder'
import { CommandBus } from './commands/command-bus'
import { runByName } from './commands/registry'
import { openDatabase } from './db/connection'
import { Dialogs } from './dialogs'
import { ExportService } from './export/export-service'
import { printPage } from './export/print-page'
import { registerIpc, sendEvent } from './ipc/register'
import { createServices } from './ipc/services'
import { JobQueue } from './jobs/job-queue'
import { JobStore } from './jobs/job-store'
import { PendingWork } from './jobs/pending-work'
import { ImportService } from './library/import-service'
import { LibraryFolder } from './library/library-folder'
import { PageTextStore } from './library/page-text-store'
import { PaperMatcher } from './library/paper-matcher'
import { Relinker } from './library/relinker'
import { TextIndexer } from './library/text-indexer'
import { setAppMenu } from './menu'
import { Grobid } from './metadata/grobid'
import { PoliteHttpClient } from './metadata/http-client'
import { LookupStatus } from './metadata/lookup-status'
import { MetadataService } from './metadata/metadata-service'
import { createSources, minIntervalOf } from './metadata/sources'
import { PluginFolder } from './plugins/plugin-folder'
import { PluginService } from './plugins/plugin-service'
import createPdfWorker from './pdf/worker?nodeWorker'
import { WorkerPdfReader } from './pdf/worker-reader'
import { ReadingPositionStore } from './reading-position-store'
import { SearchService } from './search/search-service'
import { SettingsStore } from './settings-store'
import { SittingStore } from './sitting-store'
import { createMainWindow } from './window'
import { ZoteroImporter } from './zotero/zotero-importer'

/** The composition root: the one place that creates services and connects them. */
function start(): void {
  const paths = resolveAppPaths()
  const safetyFolder = join(paths.dataFolder, 'Safety backups')
  const db = openDatabase(paths.database, {
    beforeMigrate: (old, version) => copyDatabase(old, safetyFolder, version)
  })
  const bus = new CommandBus(db)
  const settings = new SettingsStore(db)

  const libraryFolder = (): string => settings.get().libraryFolder ?? paths.defaultLibraryFolder
  const backupFolder = (): string => settings.get().backupFolder ?? join(libraryFolder(), 'Backups')
  const folder = new LibraryFolder(libraryFolder)
  // pdf.js wants a trailing forward slash, also on Windows.
  const cMapFolder = `${join(__dirname, '../renderer/pdfjs/cmaps')}/`
  const reader = new WorkerPdfReader(() => createPdfWorker({ workerData: { cMapFolder } }))
  const pageTexts = new PageTextStore(db)
  const relinker = new Relinker(db, bus, folder, reader, pageTexts)
  const matcher = new PaperMatcher(db)
  const importer = new ImportService({ db, bus, folder, reader, matcher, relinker, pageTexts })
  const http = createHttpClient()
  const sources = createSources(http, () => settings.get())
  const plugins = new PluginService({
    folder: new PluginFolder(join(paths.dataFolder, 'Plug-ins')),
    bus,
    settings,
    // A redirect could lead a plug-in to an address it wasn't allowed.
    http: createHttpClient({ redirect: 'error' })
  })
  const grobid = new Grobid(http, () => settings.get().grobidUrl)
  const status = new LookupStatus(db, bus)
  const metadata = new MetadataService({
    db,
    bus,
    sources: () => [...sources, ...plugins.sources()],
    headerReader: grobid,
    reader,
    folder,
    status
  })
  const indexer = new TextIndexer(pageTexts, folder, reader)
  const queue = new JobQueue(new JobStore(db), {
    metadata: {
      run: ({ paperId }) => metadata.lookUp(paperId),
      onGaveUp: ({ paperId }) => status.set(paperId, 'unavailable')
    },
    index: { run: ({ fileId }) => indexer.index(fileId) }
  })
  const pendingWork = new PendingWork({ db, queue, pageTexts, folder, settings, status })
  const backups = new BackupService({
    db,
    library: folder,
    appVersion: app.getVersion(),
    safetyFolder
  })
  const merger = new MergeService(db, bus, folder)
  const autoBackup = new AutoBackup(db, backups, settings, {
    chosen: backupFolder,
    fallback: safetyFolder
  })

  const search = new SearchService(db)
  const dialogs = new Dialogs(() => window)
  const exporter = new ExportService({
    db,
    bus,
    folder,
    search,
    printPage,
    chooseTarget: (name, type) => dialogs.chooseTarget(name, type),
    plugins
  })

  registerIpc(
    createServices({
      db,
      bus,
      settings,
      folder,
      importer,
      relinker,
      metadata,
      grobid,
      queue,
      pendingWork,
      backups,
      merger,
      backupFolder,
      positions: new ReadingPositionStore(db),
      sittings: new SittingStore(db),
      search,
      exporter,
      plugins,
      zotero: new ZoteroImporter({ db, bus, folder, reader, matcher, pageTexts }),
      zoteroFolder: join(app.getPath('home'), 'Zotero'),
      dialogs,
      appInfo: () => ({
        version: app.getVersion(),
        dataFolder: paths.dataFolder,
        libraryFolder: libraryFolder(),
        backupFolder: backupFolder(),
        dataSyncedBy: syncServiceOf(paths.dataFolder)
      }),
      onImportProgress: (progress) => sendEvent(window.webContents, 'importProgress', progress)
    }),
    (name, input) => runByName(bus, name, input)
  )

  const window = createMainWindow()
  const refreshMenu = (): void =>
    setAppMenu(bus.undoState(), { undo: () => bus.undo(), redo: () => bus.redo() })
  refreshMenu()
  bus.onChange((change) => {
    refreshMenu()
    sendEvent(window.webContents, 'dataChanged', change)
    if (change.tables.some((table) => table === 'files' || table === 'papers'))
      pendingWork.enqueue()
  })
  queue.onChange((jobs) => sendEvent(window.webContents, 'jobsChanged', jobs))
  settings.onChange((value) => sendEvent(window.webContents, 'settingsChanged', value))
  queue.start()
  pendingWork.enqueue()

  closeAfter(async () => {
    queue.stop()
    try {
      const backup = await autoBackup.runIfNeeded()
      if (backup?.problem) {
        dialog.showErrorBox(
          'Whylight could not reach your backup folder',
          `Your library was backed up on this computer instead:\n${backup.path}\n\n${backup.problem.message}`
        )
      }
    } catch (error) {
      dialog.showErrorBox('Whylight could not back up your library', String(error))
    }
    await reader.close()
    db.close()
  })
}

function createHttpClient(defaults: RequestInit = {}): PoliteHttpClient {
  return new PoliteHttpClient({
    // Read at call time, so tests can answer for the network. Uses the system's proxy settings.
    fetch: (url, init) => net.fetch(url, { ...defaults, ...init }),
    minInterval: minIntervalOf,
    userAgent: () => `Whylight/${app.getVersion()}`
  })
}

function copyDatabase(db: Database, folder: string, version: number): void {
  mkdirSync(folder, { recursive: true })
  db.prepare('VACUUM INTO ?').run(join(folder, `Schema ${version} ${fileTimestamp()}.db`))
}

/** Holds back quitting until `finish` is done. */
function closeAfter(finish: () => Promise<void>): void {
  let finished = false
  app.on('will-quit', (event) => {
    if (finished) return
    event.preventDefault()
    void finish().finally(() => {
      finished = true
      app.exit()
    })
  })
}

function focusExistingWindow(): void {
  const [window] = BrowserWindow.getAllWindows()
  if (window?.isMinimized()) window.restore()
  window?.focus()
}

app.setAppUserModelId('io.github.levitaet.whylight')

// Two instances would write to the same library.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', focusExistingWindow)
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(() => {
    try {
      start()
    } catch (error) {
      dialog.showErrorBox('Whylight could not open your library', String(error))
      app.exit(1)
    }
  })
} else {
  app.quit()
}
