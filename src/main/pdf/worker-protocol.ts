import type { PdfReader } from './pdf-reader'

export type PdfWorkerRequest = {
  [M in keyof PdfReader]: { method: M; args: Parameters<PdfReader[M]> }
}[keyof PdfReader]

export type PdfWorkerResponse =
  { id: number; ok: true; value: unknown } | { id: number; ok: false; message: string }
