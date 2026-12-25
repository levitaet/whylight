import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PluginManifest } from '../../shared/plugins'
import { readManifest } from './manifest'

export interface InstalledPlugin {
  manifest: PluginManifest
  /** main.js. Empty for plug-ins that only bring highlight kinds or templates. */
  code: string
}

export type FoundPlugin =
  | { folder: string; plugin: InstalledPlugin; problem: null }
  | { folder: string; plugin: null; problem: string }

/** The folder where the user puts plug-ins, each in a folder of its own. */
export class PluginFolder {
  constructor(readonly path: string) {}

  /** Creates the folder, so there is something to show. */
  ensure(): string {
    mkdirSync(this.path, { recursive: true })
    return this.path
  }

  /** Reads every plug-in without running any. */
  read(): FoundPlugin[] {
    if (!existsSync(this.path)) return []
    const names = new Set<string>()
    return readdirSync(this.path, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name: folder }) => {
        try {
          const plugin = this.readPlugin(folder)
          const { name } = plugin.manifest
          // The name is how its metadata is labelled, so it has to be the only one.
          if (names.has(name)) throw new Error(`Another plug-in is also called "${name}"`)
          names.add(name)
          return { folder, plugin, problem: null }
        } catch (error) {
          return { folder, plugin: null, problem: (error as Error).message }
        }
      })
  }

  private readPlugin(folder: string): InstalledPlugin {
    const manifestPath = join(this.path, folder, 'plugin.json')
    if (!existsSync(manifestPath)) throw new Error('It has no plugin.json')
    const manifest = readManifest(readFileSync(manifestPath, 'utf8'), folder)
    const codePath = join(this.path, folder, 'main.js')
    if (existsSync(codePath)) return { manifest, code: readFileSync(codePath, 'utf8') }
    if (manifest.hasMetadataSource || manifest.exporters.length > 0) {
      throw new Error('It has no main.js')
    }
    return { manifest, code: '' }
  }
}
