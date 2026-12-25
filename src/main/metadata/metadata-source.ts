import type { PaperIds } from '../../shared/identifiers'
import type { SourceId, SourceRecord } from '../../shared/metadata'

/** A record together with the answer it came from, which is kept so it can be read again. */
export interface FetchedRecord {
  record: SourceRecord
  raw: unknown
}

/**
 * Where metadata comes from. Every source fits this interface, so adding one means writing an adapter
 * and listing it in `index.ts`. Methods throw SourceUnavailableError when the source can't answer.
 */
export interface MetadataSource {
  readonly id: SourceId
  /** Allows so few requests that searches ask it only when the others find nothing. */
  readonly isSlow?: boolean
  /** Null when the source doesn't know the paper, or can't look up by these ids. */
  lookup(ids: PaperIds): Promise<FetchedRecord | null>
  search(title: string): Promise<FetchedRecord[]>
  /** Reads a saved `raw` answer. */
  parse(raw: unknown): SourceRecord
}
