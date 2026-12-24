import type { PdfBackupMode } from './settings'

export const BACKUP_FORMAT = 1
export const BACKUP_EXTENSION = 'whylight'

/** `manifest.json` inside a backup. docs/BACKUP-FORMAT.md describes the whole file. */
export interface BackupManifest {
  format: number
  appVersion: string
  schemaVersion: number
  createdAt: string
  /** Rows per table, deleted ones included. */
  counts: Record<string, number>
  /** SHA-256 of every data file in the zip. */
  hashes: Record<string, string>
  pdfMode: PdfBackupMode
  /** Every PDF the library knows, and whether a copy is in the PDFs folder. */
  pdfs: BackupPdf[]
}

export interface BackupPdf {
  sha256: string
  fileName: string
  included: boolean
}

export interface BackupResult {
  path: string
  createdAt: string
  pdfsCopied: number
  /** PDFs that should have been copied but aren't on this computer. */
  pdfsMissing: number
}

export interface RestorePreview {
  path: string
  createdAt: string
  appVersion: string
  papers: { backup: number; current: number }
  highlights: { backup: number; current: number }
  notes: { backup: number; current: number }
  /** Papers that will need their PDF again after restoring. */
  pdfsMissing: number
}

export interface RestoreResult {
  /** Backup of the library as it was just before. */
  safetyBackup: string
  pdfsRestored: number
  pdfsMissing: number
}
