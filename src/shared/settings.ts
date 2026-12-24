export type Theme = 'system' | 'light' | 'dark' | 'sepia'
export type PdfBackupMode = 'marked' | 'all' | 'none'

export interface Settings {
  theme: Theme
  /** Absolute path, or null for Documents\Whylight. */
  libraryFolder: string | null
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  libraryFolder: null
}
