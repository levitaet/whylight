import type { PluginManifest } from '../../shared/plugins'
import type { Command } from './command'
import { createKind } from './reading-commands'
import { createTemplate } from './research-commands'

interface PluginContents extends Pick<PluginManifest, 'highlightKinds' | 'reportTemplates'> {
  /** The plug-in's name, for the label. */
  plugin: string
}

/** Adds a plug-in's highlight kinds and templates. Ones with a name that exists are left alone. */
export const addPluginContents: Command<PluginContents, null> = {
  name: 'plugin.addContents',
  label: ({ plugin }) => `Add ${plugin}`,
  apply(context, { highlightKinds, reportTemplates }) {
    const namesIn = (table: 'highlight_kinds' | 'report_templates'): Set<unknown> =>
      new Set(
        context.db.prepare(`SELECT name FROM ${table} WHERE deleted_at IS NULL`).pluck().all()
      )
    const kinds = namesIn('highlight_kinds')
    const templates = namesIn('report_templates')
    for (const kind of highlightKinds) if (!kinds.has(kind.name)) createKind.apply(context, kind)
    for (const template of reportTemplates) {
      if (!templates.has(template.name)) createTemplate.apply(context, template)
    }
    return null
  }
}
