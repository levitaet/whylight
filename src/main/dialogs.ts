import { dialog, shell, type BrowserWindow, type OpenDialogOptions } from 'electron'
import { BACKUP_EXTENSION } from '../shared/backup'

/** Windows' own dialogs, attached to the app window. */
export class Dialogs {
  constructor(private readonly window: () => BrowserWindow) {}

  async chooseFolder(title: string): Promise<string | null> {
    return (await this.open({ title, properties: ['openDirectory', 'createDirectory'] }))[0] ?? null
  }

  choosePdfs(): Promise<string[]> {
    return this.open({
      title: 'Add papers',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile', 'multiSelections']
    })
  }

  async chooseBackup(defaultPath: string): Promise<string | null> {
    const [path] = await this.open({
      title: 'Open a backup',
      defaultPath,
      filters: [{ name: 'Whylight backup', extensions: [BACKUP_EXTENSION] }],
      properties: ['openFile']
    })
    return path ?? null
  }

  showInFolder(path: string): void {
    shell.showItemInFolder(path)
  }

  private async open(options: OpenDialogOptions): Promise<string[]> {
    const { filePaths } = await dialog.showOpenDialog(this.window(), options)
    return filePaths
  }
}
