import type { HighlightKind, ReportTemplate } from './entities'

/** The version of the plug-in API described in docs/PLUGINS.md. */
export const PLUGIN_API = 1

export interface PluginPermissions {
  /** Web addresses its metadata source may ask, such as "api.example.org". */
  hosts: string[]
  /** Its exporters get the papers being exported, with highlights and notes. */
  papers: boolean
}

export interface ExporterInfo {
  id: string
  /** Such as "RIS". */
  name: string
  /** Of the file it makes, without the dot. */
  extension: string
}

/** What plugin.json says. */
export interface PluginManifest {
  /** Also the name of its folder. */
  id: string
  name: string
  version: string
  description: string
  permissions: PluginPermissions
  hasMetadataSource: boolean
  exporters: ExporterInfo[]
  highlightKinds: Pick<HighlightKind, 'name' | 'icon' | 'color' | 'hint'>[]
  reportTemplates: Pick<ReportTemplate, 'name' | 'body'>[]
}

export type PluginView =
  | { folder: string; problem: string; manifest: null }
  | {
      folder: string
      problem: null
      manifest: PluginManifest
      isOn: boolean
      /** It was on, but this version asks for more than was allowed. */
      wantsMore: boolean
    }

export interface PluginExporter extends ExporterInfo {
  pluginId: string
}

/** What an exporter gets for each paper. */
export interface ExportedPaper {
  title: string
  authors: string[]
  year: number | null
  publishedOn: string | null
  venue: string | null
  paperType: string | null
  volume: string | null
  issue: string | null
  pages: string | null
  publisher: string | null
  doi: string | null
  arxivId: string | null
  isbn: string | null
  url: string | null
  abstract: string | null
  citationKey: string | null
  status: string
  notes: string[]
  highlights: {
    kind: string
    reason: string
    quote: string
    paraphrase: string | null
    answer: string | null
    page: number
  }[]
}
