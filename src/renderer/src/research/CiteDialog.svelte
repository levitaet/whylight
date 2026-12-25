<script lang="ts">
  import Dialog from '../components/Dialog.svelte'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperId: string
    citationKey: string | null
    onclose: () => void
  }
  const { paperId, citationKey, onclose }: Props = $props()

  // Asking for the entry gives the paper its key.
  const entry = new LiveQuery<string>(
    () => window.whylight.exports.bibtex([paperId]),
    ['papers', 'paper_authors', 'venues'],
    ''
  )

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(entry.value)
      toasts.show('BibTeX copied')
      onclose()
    } catch (error) {
      toasts.error(error)
    }
  }
</script>

<Dialog title="Cite this paper" isWide {onclose}>
  <label>
    <span>Citation key</span>
    <input
      type="text"
      value={citationKey ?? ''}
      spellcheck="false"
      onchange={async ({ currentTarget }) => {
        const isSaved = await run('citation.setKey', { paperId, key: currentTarget.value })
        if (isSaved === undefined) currentTarget.value = citationKey ?? ''
      }}
    />
    <span class="muted">Changes only when you change it.</span>
  </label>
  <pre>{entry.value}</pre>
  {#snippet actions()}
    <button class="button" onclick={onclose}>Close</button>
    <button class="button primary" disabled={!entry.loaded} onclick={() => void copy()}>
      Copy BibTeX
    </button>
  {/snippet}
</Dialog>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  input {
    width: 220px;
    font-family: Consolas, monospace;
  }
  pre {
    max-height: 45vh;
    margin: 0;
    padding: 12px;
    overflow: auto;
    background: var(--surface-sunken);
    border-radius: var(--radius-small);
    font:
      13px/1.5 Consolas,
      monospace;
    white-space: pre-wrap;
    user-select: text;
  }
</style>
