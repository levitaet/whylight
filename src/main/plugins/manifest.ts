import { PLUGIN_API, type ExporterInfo, type PluginManifest } from '../../shared/plugins'

type Json = Record<string, unknown>

const ID = /^[a-z0-9][a-z0-9-]{1,48}$/
/** Public host names only, so a plug-in can't reach this computer or the local network by address. */
const HOST = /^([a-z0-9-]+\.)+[a-z]{2,}$/
const LOCAL_HOST = /\.(local|localhost|internal|lan|home|test)$/
/** Text formats only, so an export is never a program. */
const EXTENSION = /^(bib|csv|enw|json|md|opml|org|ris|tex|tsv|txt|xml|yaml)$/
const COLOR = /^#[0-9a-f]{6}$/i

/** Reads plugin.json. Throws an error that tells its author what to fix. */
export function readManifest(text: string, folder: string): PluginManifest {
  const json = parse(text)
  if (json['api'] !== PLUGIN_API) {
    throw new Error(`It needs plug-in API ${json['api']}, and this Whylight has ${PLUGIN_API}`)
  }
  const id = matching(json, 'id', ID)
  if (id !== folder) throw new Error(`Its folder must be called "${id}", like its id`)

  const permissions = isObject(json['permissions']) ? json['permissions'] : {}
  const manifest: PluginManifest = {
    id,
    name: string(json, 'name'),
    version: string(json, 'version'),
    description: string(json, 'description'),
    permissions: {
      hosts: list(permissions, 'hosts').map(readHost),
      papers: permissions['papers'] === true
    },
    hasMetadataSource: json['metadataSource'] === true,
    exporters: objects(json, 'exporters').map(readExporter),
    highlightKinds: objects(json, 'highlightKinds').map((kind) => ({
      name: string(kind, 'name'),
      icon: optional(kind, 'icon') ?? 'flag',
      color: matching(kind, 'color', COLOR),
      hint: optional(kind, 'hint') ?? ''
    })),
    reportTemplates: objects(json, 'reportTemplates').map((template) => ({
      name: string(template, 'name'),
      body: string(template, 'body')
    }))
  }
  if (manifest.exporters.length > 0 && !manifest.permissions.papers) {
    throw new Error('Its exporters need "papers": true under "permissions"')
  }
  if (manifest.hasMetadataSource && manifest.permissions.hosts.length === 0) {
    throw new Error('Its metadata source needs "hosts" under "permissions"')
  }
  return manifest
}

function parse(text: string): Json {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    throw new Error(`plugin.json is not valid JSON: ${(error as Error).message}`, { cause: error })
  }
  if (!isObject(json)) throw new Error('plugin.json must hold an object')
  return json
}

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function string(json: Json, key: string): string {
  const value = json[key]
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`"${key}" is missing`)
  return value.trim()
}

const optional = (json: Json, key: string): string | null =>
  json[key] === undefined ? null : string(json, key)

function matching(json: Json, key: string, pattern: RegExp): string {
  const value = string(json, key)
  if (!pattern.test(value)) throw new Error(`"${value}" can't be used as "${key}"`)
  return value
}

function list(json: Json, key: string): unknown[] {
  const value = json[key] ?? []
  if (!Array.isArray(value)) throw new Error(`"${key}" must be a list`)
  return value
}

function objects(json: Json, key: string): Json[] {
  const values = list(json, key)
  if (!values.every(isObject)) throw new Error(`"${key}" must be a list of objects`)
  return values
}

function readHost(value: unknown): string {
  if (typeof value !== 'string' || !HOST.test(value) || LOCAL_HOST.test(value)) {
    throw new Error(`"${String(value)}" is not a public host name, such as api.example.org`)
  }
  return value
}

const readExporter = (json: Json): ExporterInfo => ({
  id: matching(json, 'id', ID),
  name: string(json, 'name'),
  extension: matching(json, 'extension', EXTENSION)
})
