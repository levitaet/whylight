export type Theme = 'system' | 'light' | 'dark' | 'sepia'
export type PdfBackupMode = 'marked' | 'all' | 'none'

export interface Settings {
  theme: Theme
  /** Absolute path, or null for Documents\Whylight. */
  libraryFolder: string | null
  /** Absolute path, or null for Backups inside the library folder. */
  backupFolder: string | null
  pdfBackupMode: PdfBackupMode
  /** Back up when Whylight closes, if anything changed. */
  autoBackup: boolean
  /** How many automatic backups to keep. */
  autoBackupCount: number
  /** Recolour PDF pages in the dark theme. Figures keep their colours. */
  darkPages: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  libraryFolder: null,
  backupFolder: null,
  pdfBackupMode: 'marked',
  autoBackup: true,
  autoBackupCount: 10,
  darkPages: true
}
