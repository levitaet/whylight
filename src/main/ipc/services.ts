import { app } from 'electron'
import type { AppPaths } from '../app-paths'
import type { CommandBus } from '../commands/command-bus'
import type { SettingsStore } from '../settings-store'
import type { ServiceHandlers } from './register'

export interface ServiceDependencies {
  bus: CommandBus
  settings: SettingsStore
  paths: AppPaths
}

export function createServices({ bus, settings, paths }: ServiceDependencies): ServiceHandlers {
  return {
    app: {
      info: () => ({
        version: app.getVersion(),
        dataFolder: paths.dataFolder,
        libraryFolder: settings.get().libraryFolder ?? paths.defaultLibraryFolder
      })
    },
    history: {
      undo: () => bus.undo(),
      redo: () => bus.redo(),
      state: () => bus.undoState()
    },
    settings: {
      get: () => settings.get(),
      update: (patch) => settings.update(patch)
    }
  }
}
