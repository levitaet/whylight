import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import type { LibraryFile } from '../../shared/entities'
import { findPaperIds, type PaperIds } from '../../shared/identifiers'
import type { PdfAnalysis, PdfReader } from '../pdf/pdf-reader'
import { fingerprintOf } from './fingerprint'
import { sha256Of } from './library-folder'

/** A PDF outside the library, read and ready to be added. */
export interface PdfCandidate {
  path: string
  file: Omit<
    LibraryFile,
    'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'paperId' | 'kind' | 'fileName' | 'isPrimary'
  >
  analysis: PdfAnalysis
  ids: PaperIds
}

export async function readCandidate(reader: PdfReader, path: string): Promise<PdfCandidate> {
  const [sha256, { size }, analysis] = await Promise.all([
    sha256Of(path),
    stat(path),
    reader.analyze(path)
  ])
  const originalName = basename(path)
  return {
    path,
    analysis,
    ids: findPaperIds({
      pdfInfo: analysis.info,
      fileName: originalName,
      pages: analysis.pages.slice(0, 3)
    }),
    file: {
      sha256,
      fingerprint: fingerprintOf(analysis.pages),
      originalName,
      sizeBytes: size,
      pageCount: analysis.pageCount,
      hasText: analysis.pages.some((page) => page.trim() !== '')
    }
  }
}
