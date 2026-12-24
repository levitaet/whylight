import { app, BrowserWindow, dialog } from 'electron'
import { resolveAppPaths } from './app-paths'
import { CommandBus } from './commands/command-bus'
import { runByName } from './commands/registry'
import { openDatabase } from './db/connection'
import { registerIpc, sendEvent } from './ipc/register'
import { createServices } from './ipc/services'
import { setAppMenu } from './menu'
import { SettingsStore } from './settings-store'
import { createMainWindow } from './window'

/** The composition root: the one place that creates services and connects them. */
function start(): void {
  const paths = resolveAppPaths()
  const db = openDatabase(paths.database)
  const bus = new CommandBus(db)
  const settings = new SettingsStore(db)

  registerIpc(createServices({ bus, settings, paths }), (name, input) =>
    runByName(bus, name, input)
  )

  const window = createMainWindow()
  const refreshMenu = (): void =>
    setAppMenu(bus.undoState(), { undo: () => bus.undo(), redo: () => bus.redo() })
  refreshMenu()
  bus.onChange((change) => {
    refreshMenu()
    sendEvent(window.webContents, 'dataChanged', change)
  })
  settings.onChange((value) => sendEvent(window.webContents, 'settingsChanged', value))

  app.on('will-quit', () => db.close())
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
