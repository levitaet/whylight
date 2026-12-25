import { dialog, shell, type BrowserWindow, type OpenDialogOptions } from 'electron'
import { BACKUP_EXTENSION } from '../shared/backup'
import type { FileType } from './export/export-service'
import { safeName } from './library/library-folder'

/** Windows' own dialogs, attached to the app window. */
export class Dialogs {
  constructor(private readonly window: () => BrowserWindow) {}

  async chooseFolder(title: string, defaultPath?: string): Promise<string | null> {
    const [path] = await this.open({
      title,
      defaultPath,
      properties: ['openDirectory', 'createDirectory']
    })
    return path ?? null
  }

  choosePdfs(): Promise<string[]> {
    return this.open({
      title: 'Add papers',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile', 'multiSelections']
    })
  }

  async chooseNotes(): Promise<string | null> {
    const [path] = await this.open({
      title: 'Attach handwritten notes',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile']
    })
    return path ?? null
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

  /** Where to save an export. The last folder used is offered again by Windows. */
  async chooseTarget(suggestedName: string, { name, extension }: FileType): Promise<string | null> {
    const { filePath } = await dialog.showSaveDialog(this.window(), {
      defaultPath: `${safeName(suggestedName)}.${extension}`,
      filters: [{ name, extensions: [extension] }]
    })
    return filePath || null
  }

  async openFolder(path: string): Promise<void> {
    const problem = await shell.openPath(path)
    if (problem) throw new Error(problem)
  }

  showInFolder(path: string): void {
    shell.showItemInFolder(path)
  }

  private async open(options: OpenDialogOptions): Promise<string[]> {
    const { filePaths } = await dialog.showOpenDialog(this.window(), options)
    return filePaths
  }
}
