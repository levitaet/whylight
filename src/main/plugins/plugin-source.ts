import type { PaperIds } from '../../shared/identifiers'
import type { SourceId, SourceRecord } from '../../shared/metadata'
import { SourceUnavailableError, type HttpClient } from '../metadata/http-client'
import type { FetchedRecord, MetadataSource } from '../metadata/metadata-source'
import type { InstalledPlugin } from './plugin-folder'
import { readRecord } from './plugin-record'
import { runInSandbox } from './sandbox'

/** Makes a plug-in's metadata source work like the built-in ones. */
export class PluginSource implements MetadataSource {
  readonly id: SourceId

  constructor(
    private readonly plugin: InstalledPlugin,
    private readonly http: HttpClient
  ) {
    this.id = `plugin:${plugin.manifest.name}`
  }

  async lookup(ids: PaperIds): Promise<FetchedRecord | null> {
    const raw = await this.ask('lookup', ids)
    return raw === null ? null : { raw, record: this.parse(raw) }
  }

  async search(title: string): Promise<FetchedRecord[]> {
    const found = await this.ask('search', title)
    if (!Array.isArray(found)) throw new Error('"search" must return a list')
    return found.map((raw) => ({ raw, record: this.parse(raw) }))
  }

  parse(raw: unknown): SourceRecord {
    return readRecord(this.id, raw)
  }

  private async ask(name: 'lookup' | 'search', question: unknown): Promise<unknown> {
    let unreachable: SourceUnavailableError | null = null
    try {
      return await runInSandbox({
        code: this.plugin.code,
        group: 'metadataSource',
        name,
        args: [question],
        fetchText: async (url) => {
          this.requireAllowed(url)
          try {
            return await this.http.get(url)
          } catch (error) {
            if (error instanceof SourceUnavailableError) unreachable = error
            throw error
          }
        }
      })
    } catch (error) {
      // The sandbox only passes on the message, and being offline is not the plug-in's fault.
      throw unreachable ?? error
    }
  }

  private requireAllowed(address: string): void {
    const url = URL.parse(address)
    const { hosts } = this.plugin.manifest.permissions
    const isAllowed = url?.protocol === 'https:' && url.port === '' && hosts.includes(url.hostname)
    if (!isAllowed) throw new Error(`This plug-in may not ask ${url?.host ?? address}`)
  }
}
