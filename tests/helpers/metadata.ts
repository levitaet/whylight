import { SourceUnavailableError } from '../../src/main/metadata/http-client'
import { LookupStatus } from '../../src/main/metadata/lookup-status'
import type { FetchedRecord, MetadataSource } from '../../src/main/metadata/metadata-source'
import { MetadataService } from '../../src/main/metadata/metadata-service'
import { author } from '../../src/main/metadata/normalize'
import type { PaperIds } from '../../src/shared/identifiers'
import type { SourceId, SourceRecord } from '../../src/shared/metadata'
import type { LibraryHarness } from './library'
import { createPdfReader } from './pdf'

export const LANTERNS = 'Lanterns in the Margin: Why Readers Forget Their Own Annotations'

export function record(
  source: SourceId,
  values: SourceRecord['values'] = {},
  rest: Partial<Omit<SourceRecord, 'source' | 'values'>> = {}
): SourceRecord {
  return {
    source,
    externalId: `${source}-1`,
    values: { title: LANTERNS, ...values },
    authors: [author('Ada Moreno'), author('Ravi Okafor'), author('Lin Petersen')],
    venue: null,
    ...rest
  }
}

export const fetched = (value: SourceRecord): FetchedRecord => ({ record: value, raw: value })

/** A source that answers from memory. `isDown` makes it unreachable. */
export class FakeSource implements MetadataSource {
  isDown = false
  requests = 0

  constructor(
    readonly id: SourceId,
    private readonly known: SourceRecord[] = [],
    readonly isSlow = false
  ) {}

  async lookup(ids: PaperIds): Promise<FetchedRecord | null> {
    this.answerOrFail()
    const found = this.known.find(
      ({ values }) =>
        (ids.doi && values.doi === ids.doi) || (ids.arxivId && values.arxivId === ids.arxivId)
    )
    return found ? fetched(found) : null
  }

  async search(): Promise<FetchedRecord[]> {
    this.answerOrFail()
    return this.known.map(fetched)
  }

  parse(raw: unknown): SourceRecord {
    return raw as SourceRecord
  }

  private answerOrFail(): void {
    this.requests++
    if (this.isDown) throw new SourceUnavailableError(`${this.id} is down`)
  }
}

export function createMetadata(
  library: LibraryHarness,
  sources: MetadataSource[]
): MetadataService {
  const { db, bus, folder } = library
  const status = new LookupStatus(db, bus)
  return new MetadataService({ db, bus, folder, sources, status, reader: createPdfReader() })
}
