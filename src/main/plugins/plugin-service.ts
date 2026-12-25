import type {
  ExportedPaper,
  PluginExporter,
  PluginPermissions,
  PluginView
} from '../../shared/plugins'
import type { CommandBus } from '../commands/command-bus'
import { addPluginContents } from '../commands/plugin-command'
import type { HttpClient } from '../metadata/http-client'
import type { MetadataSource } from '../metadata/metadata-source'
import type { SettingsStore } from '../settings-store'
import type { FoundPlugin, InstalledPlugin, PluginFolder } from './plugin-folder'
import { PluginSource } from './plugin-source'
import { runInSandbox } from './sandbox'

interface PluginDependencies {
  folder: PluginFolder
  bus: CommandBus
  settings: SettingsStore
  http: HttpClient
}

/**
 * Knows which plug-ins are on and what they add. A plug-in is off until the user allows what it asks
 * for, and is off again when a new version asks for more.
 */
export class PluginService {
  private found: FoundPlugin[]

  constructor(private readonly deps: PluginDependencies) {
    this.found = deps.folder.read()
  }

  /** Reads the folder again, so new and changed plug-ins show up. */
  list(): PluginView[] {
    this.found = this.deps.folder.read()
    const { plugins } = this.deps.settings.get()
    return this.found.map(({ folder, plugin, problem }) =>
      plugin
        ? {
            folder,
            problem: null,
            manifest: plugin.manifest,
            isOn: this.isOn(plugin),
            wantsMore: Object.hasOwn(plugins, plugin.manifest.id) && !this.isOn(plugin)
          }
        : { folder, problem, manifest: null }
    )
  }

  /** Creates the folder if needed. */
  folderPath(): string {
    return this.deps.folder.ensure()
  }

  /** `allowed` is what the user was shown, in case the files changed since. */
  turnOn(id: string, allowed: PluginPermissions): void {
    const plugin = this.installed().find(({ manifest }) => manifest.id === id)
    if (!plugin) throw new Error('This plug-in is no longer in the folder')
    if (!isWithin(plugin.manifest.permissions, allowed)) {
      throw new Error('This plug-in changed. Look at what it asks for again.')
    }
    const { settings, bus } = this.deps
    settings.update({ plugins: { ...settings.get().plugins, [id]: allowed } })
    const { name, highlightKinds, reportTemplates } = plugin.manifest
    if (highlightKinds.length + reportTemplates.length > 0) {
      bus.execute(addPluginContents, { plugin: name, highlightKinds, reportTemplates })
    }
  }

  /** Kinds and templates stay, because highlights may use them. */
  turnOff(id: string): void {
    const plugins = { ...this.deps.settings.get().plugins }
    delete plugins[id]
    this.deps.settings.update({ plugins })
  }

  sources(): MetadataSource[] {
    return this.active()
      .filter(({ manifest }) => manifest.hasMetadataSource)
      .map((plugin) => new PluginSource(plugin, this.deps.http))
  }

  exporters(): PluginExporter[] {
    return this.active().flatMap(({ manifest }) =>
      manifest.exporters.map((exporter) => ({ ...exporter, pluginId: manifest.id }))
    )
  }

  /** Runs without a network, so what is exported can't be sent anywhere. */
  async export(pluginId: string, exporterId: string, papers: ExportedPaper[]): Promise<string> {
    const plugin = this.active().find(({ manifest }) => manifest.id === pluginId)
    if (!plugin) throw new Error('This plug-in is off')
    const text = await runInSandbox({
      code: plugin.code,
      group: 'exporters',
      name: exporterId,
      args: [papers]
    })
    if (typeof text !== 'string') throw new Error(`"${exporterId}" must return text`)
    return text
  }

  private active(): InstalledPlugin[] {
    return this.installed().filter((plugin) => this.isOn(plugin))
  }

  private installed(): InstalledPlugin[] {
    return this.found.flatMap(({ plugin }) => plugin ?? [])
  }

  private isOn({ manifest: { id, permissions } }: InstalledPlugin): boolean {
    const { plugins } = this.deps.settings.get()
    return Object.hasOwn(plugins, id) && isWithin(permissions, plugins[id])
  }
}

const isWithin = (asked: PluginPermissions, allowed: PluginPermissions): boolean =>
  (allowed.papers || !asked.papers) && asked.hosts.every((host) => allowed.hosts.includes(host))
