import { app, BrowserWindow, dialog } from 'electron'
import type { Database } from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { resolveAppPaths } from './app-paths'
import { AutoBackup } from './backup/auto-backup'
import { BackupService } from './backup/backup-service'
import { fileTimestamp } from './backup/file-timestamp'
import { CommandBus } from './commands/command-bus'
import { runByName } from './commands/registry'
import { openDatabase } from './db/connection'
import { Dialogs } from './dialogs'
import { registerIpc, sendEvent } from './ipc/register'
import { createServices } from './ipc/services'
import { ImportService } from './library/import-service'
import { LibraryFolder } from './library/library-folder'
import { PageTextStore } from './library/page-text-store'
import { PaperMatcher } from './library/paper-matcher'
import { Relinker } from './library/relinker'
import { TextIndexer } from './library/text-indexer'
import { setAppMenu } from './menu'
import createPdfWorker from './pdf/worker?nodeWorker'
import { WorkerPdfReader } from './pdf/worker-reader'
import { ReadingPositionStore } from './reading-position-store'
import { SettingsStore } from './settings-store'
import { createMainWindow } from './window'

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
  const indexer = new TextIndexer(pageTexts, folder, reader)
  const relinker = new Relinker(db, bus, folder, reader, pageTexts)
  const matcher = new PaperMatcher(db)
  const importer = new ImportService({ db, bus, folder, reader, matcher, relinker, pageTexts })
  const backups = new BackupService({
    db,
    library: folder,
    appVersion: app.getVersion(),
    safetyFolder
  })
  const autoBackup = new AutoBackup(db, backups, settings, backupFolder)

  registerIpc(
    createServices({
      db,
      bus,
      settings,
      folder,
      importer,
      relinker,
      backups,
      backupFolder,
      positions: new ReadingPositionStore(db),
      dialogs: new Dialogs(() => window),
      appInfo: () => ({
        version: app.getVersion(),
        dataFolder: paths.dataFolder,
        libraryFolder: libraryFolder(),
        backupFolder: backupFolder()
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
    if (change.tables.includes('files')) void indexer.run()
  })
  settings.onChange((value) => sendEvent(window.webContents, 'settingsChanged', value))
  void indexer.run()

  closeAfter(async () => {
    try {
      await autoBackup.runIfNeeded()
    } catch (error) {
      dialog.showErrorBox('Whylight could not back up your library', String(error))
    }
    await reader.close()
    db.close()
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
