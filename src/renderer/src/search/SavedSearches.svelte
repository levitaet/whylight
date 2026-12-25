<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import type { SavedSearch } from '../../../shared/entities'
  import { isEmptyQuery, type SearchQuery } from '../../../shared/search'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'

  interface Props {
    query: SearchQuery
    onopen: (query: SearchQuery) => void
  }
  const { query, onopen }: Props = $props()

  const saved = new LiveQuery<SavedSearch[]>(
    () => window.whylight.search.saved(),
    ['saved_searches'],
    []
  )
  let name = $state<string | null>(null)

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    if (name?.trim()) await run('search.save', { name, query })
    name = null
  }

  const focus = (element: HTMLElement): void => element.focus()
</script>

{#if saved.value.length > 0 || !isEmptyQuery(query)}
  <section aria-label="Saved searches">
    <h2>Saved searches</h2>
    {#each saved.value as { id, name: label, query: savedQuery } (id)}
      <div class="saved">
        <button class="link-button" onclick={() => onopen(savedQuery)}>{label}</button>
        <button
          class="remove"
          aria-label="Delete {label}"
          title="Delete"
          onclick={() => void run('search.remove', { id })}><X size={13} /></button
        >
      </div>
    {/each}
    {#if name !== null}
      <form onsubmit={(event) => void save(event)}>
        <input
          type="text"
          aria-label="Name of the search"
          placeholder="Name, then Enter"
          bind:value={name}
          use:focus
          onkeydown={(event) => {
            if (event.key === 'Escape') name = null
          }}
        />
      </form>
    {:else if !isEmptyQuery(query)}
      <button class="link-button" onclick={() => (name = query.text.trim())}>
        Save this search
      </button>
    {/if}
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-bottom: 18px;
    font-size: 13px;
  }
  h2 {
    margin-bottom: 4px;
    font-size: 12px;
  }
  .saved {
    display: flex;
    justify-content: space-between;
  }
  .remove {
    display: grid;
    place-items: center;
    padding: 0 2px;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  input {
    width: 100%;
  }
</style>
