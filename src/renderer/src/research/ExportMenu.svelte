<script lang="ts">
  import type { PluginExporter } from '../../../shared/plugins'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperIds: string[]
    /** Suggested name of the file. */
    name: string
  }
  const { paperIds, name }: Props = $props()

  let exporters = $state.raw<PluginExporter[]>([])
  window.whylight.plugins.exporters().then((found) => (exporters = found), toasts.error)

  async function save(write: () => Promise<string | null>): Promise<void> {
    try {
      const path = await write()
      if (path) toasts.show(`Saved to ${path}`)
    } catch (error) {
      toasts.error(error)
    }
  }
  const ids = (): string[] => $state.snapshot(paperIds)
  const saveBibtex = (): unknown => save(() => window.whylight.exports.saveBibtex(ids(), name))
  const saveWith = ({ pluginId, id }: PluginExporter): unknown =>
    save(() => window.whylight.exports.saveWith({ pluginId, id }, ids(), name))

  function choose({ currentTarget }: { currentTarget: HTMLSelectElement }): void {
    const { value } = currentTarget
    currentTarget.value = ''
    if (value === 'bibtex') saveBibtex()
    else saveWith(exporters[Number(value)])
  }
</script>

{#if exporters.length === 0}
  <button class="button" disabled={paperIds.length === 0} onclick={saveBibtex}>
    Export citations
  </button>
{:else}
  <select aria-label="Export" disabled={paperIds.length === 0} value="" onchange={choose}>
    <option value="" disabled hidden>Export as…</option>
    <option value="bibtex">BibTeX</option>
    {#each exporters as exporter, index (index)}
      <option value={String(index)}>{exporter.name}</option>
    {/each}
  </select>
{/if}
