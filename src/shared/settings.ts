import type { PluginPermissions } from './plugins'

export type Theme = 'system' | 'light' | 'dark' | 'sepia'
export type PdfBackupMode = 'marked' | 'all' | 'none'

export interface Settings {
  /** The welcome screen was closed. */
  isSetUp: boolean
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
  /** Look up new papers in the open metadata sources, which sends them the paper's id or title. */
  lookUpAutomatically: boolean
  /** Sent to Crossref and OpenAlex, which then answer faster. */
  contactEmail: string | null
  openAlexKey: string | null
  /** Address of the user's own GROBID, which reads PDFs the sources can't identify. Null is off. */
  grobidUrl: string | null
  /** Plug-ins that are on, by id, with what the user allowed them. */
  plugins: Record<string, PluginPermissions>
}

export const DEFAULT_SETTINGS: Settings = {
  isSetUp: false,
  theme: 'system',
  libraryFolder: null,
  backupFolder: null,
  pdfBackupMode: 'marked',
  autoBackup: true,
  autoBackupCount: 10,
  darkPages: true,
  lookUpAutomatically: true,
  contactEmail: null,
  openAlexKey: null,
  grobidUrl: null,
  plugins: {}
}
