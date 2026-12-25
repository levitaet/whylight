import type { PaperIds } from '../../shared/identifiers'
import type { SourceId, SourceRecord } from '../../shared/metadata'

/** A record together with the answer it came from, which is kept so it can be read again. */
export interface FetchedRecord {
  record: SourceRecord
  raw: unknown
}

export interface RecordReader {
  readonly id: SourceId
  /** Reads a saved `raw` answer. */
  parse(raw: unknown): SourceRecord
}

/**
 * Where metadata comes from. Every source fits this interface, so adding one means writing an adapter
 * and listing it in `index.ts`. Methods throw SourceUnavailableError when the source can't answer.
 */
export interface MetadataSource extends RecordReader {
  /** Allows so few requests that searches ask it only when the others find nothing. */
  readonly isSlow?: boolean
  /** Null when the source doesn't know the paper, or can't look up by these ids. */
  lookup(ids: PaperIds): Promise<FetchedRecord | null>
  search(title: string): Promise<FetchedRecord[]>
}

/** Reads what is printed on a PDF, for papers the sources can't identify. */
export interface HeaderReader extends RecordReader {
  /** Null when it is switched off or finds no title. */
  read(pdfPath: string): Promise<FetchedRecord | null>
}
