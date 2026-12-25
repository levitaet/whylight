<script lang="ts">
  import { plural } from '../../../shared/text'
  import type { ZoteroKinds, ZoteroPreview, ZoteroResult } from '../../../shared/zotero'
  import Dialog from '../components/Dialog.svelte'
  import { undoAction } from '../stores/history.svelte'
  import { importer } from '../stores/importer.svelte'
  import { kinds } from '../stores/kinds.svelte'
  import { toasts } from '../stores/toasts.svelte'

  let preview = $state<ZoteroPreview | null>(null)
  let chosen = $state<ZoteroKinds>({})
  let result = $state<ZoteroResult | null>(null)
  let isBusy = $state(false)

  async function choose(): Promise<void> {
    try {
      preview = await window.whylight.zotero.choose()
      chosen = Object.fromEntries(
        (preview?.colors ?? []).map(({ color, kindId }) => [color, kindId])
      )
    } catch (error) {
      toasts.error(error)
    }
  }

  async function start(folder: string): Promise<void> {
    const picked = $state.snapshot(chosen)
    preview = null
    isBusy = true
    try {
      const imported = await importer.track(window.whylight.zotero.import(folder, picked))
      toasts.show(`Imported ${plural(imported.added, 'paper')} from Zotero`, undoAction)
      const isWorthTelling = imported.updated + imported.asAreas + imported.leftOut > 0
      if (isWorthTelling || imported.problems.length > 0) result = imported
    } catch (error) {
      toasts.error(error)
    } finally {
      isBusy = false
    }
  }
</script>

<button class="button" disabled={isBusy} onclick={() => void choose()}>Import from Zotero…</button>

{#if preview}
  {@const { folder, papers, withoutPdf, collections, notes, highlights, drawings, colors } =
    preview}
  <Dialog title="Import from Zotero" onclose={() => (preview = null)}>
    <p>
      {plural(papers, 'paper')}, {plural(collections, 'collection')}, {plural(notes, 'note')} and
      {plural(highlights, 'highlight')}.
    </p>
    {#if withoutPdf > 0}
      <p>{plural(withoutPdf, 'paper')} without a PDF on this computer will show “PDF needed”.</p>
    {/if}
    {#if drawings > 0}
      <p>
        {plural(drawings, 'pen drawing')} will stay in Zotero, because Whylight can't show them.
      </p>
    {/if}
    {#if colors.length > 0}
      <p>What does each color mean to you? Your comments become the reasons.</p>
      <ul>
        {#each colors as { color, count } (color)}
          <li>
            <span class="swatch" style:background={color || 'transparent'}></span>
            <span class="count">{plural(count, 'highlight')}</span>
            <select bind:value={chosen[color]} aria-label="Kind for {color}">
              {#each kinds.active as { id, name } (id)}<option value={id}>{name}</option>{/each}
            </select>
          </li>
        {/each}
      </ul>
    {/if}
    {#snippet actions()}
      <button class="button" onclick={() => (preview = null)}>Cancel</button>
      <button class="button primary" disabled={papers === 0} onclick={() => void start(folder)}>
        Import
      </button>
    {/snippet}
  </Dialog>
{/if}

{#if result}
  {@const { added, updated, asAreas, leftOut, problems } = result}
  <Dialog title="Imported from Zotero" onclose={() => (result = null)}>
    <p>
      {plural(added, 'new paper')}{updated > 0
        ? `, and ${plural(updated, 'paper')} you already had`
        : ''}.
    </p>
    {#if asAreas > 0}
      <p>
        {plural(asAreas, 'highlight')} became an area, because the words weren't found in the PDF's text.
      </p>
    {/if}
    {#if leftOut > 0}
      <p>
        {plural(leftOut, 'highlight')} stayed in Zotero, because your library has another version of that
        PDF.
      </p>
    {/if}
    {#if problems.length > 0}
      <p>Could not be imported:</p>
      <ul>
        {#each problems as { title, message }, index (index)}<li>{title}: {message}</li>{/each}
      </ul>
    {/if}
    {#snippet actions()}
      <button class="button primary" onclick={() => (result = null)}>OK</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 40vh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .swatch {
    flex: none;
    width: 18px;
    height: 18px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
  }
  .count {
    width: 110px;
  }
</style>
