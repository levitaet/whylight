<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import { run } from '../stores/history.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { flattenCollections } from './collection-tree'
  import { liveCollections } from './queries'

  const collections = liveCollections()
  const nodes = $derived(flattenCollections(collections.value))
  const currentId = $derived(
    navigation.route.name === 'library' ? navigation.route.collectionId : undefined
  )
  let newName = $state<string | null>(null)

  async function create(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    const name = newName?.trim()
    newName = null
    if (!name) return
    const created = await run('collection.create', { name, parentId: null })
    if (created) navigation.go({ name: 'library', collectionId: created.id })
  }

  const focus = (element: HTMLElement): void => element.focus()
</script>

<div class="head">
  <h2>Collections</h2>
  <button aria-label="New collection" title="New collection" onclick={() => (newName = '')}>
    <Plus size={14} />
  </button>
</div>
<div class="tree">
  {#each nodes as { id, name, depth, paperIds } (id)}
    <button
      class="item"
      style:padding-left="{10 + depth * 14}px"
      aria-current={id === currentId ? 'page' : undefined}
      onclick={() => navigation.go({ name: 'library', collectionId: id })}
    >
      <span class="name">{name}</span>
      <span class="count">{paperIds.size}</span>
    </button>
  {/each}
  {#if newName !== null}
    <form onsubmit={(event) => void create(event)}>
      <input
        type="text"
        aria-label="Name of the collection"
        placeholder="Name, then Enter"
        bind:value={newName}
        use:focus
        onblur={() => (newName = null)}
        onkeydown={(event) => {
          if (event.key === 'Escape') newName = null
        }}
      />
    </form>
  {/if}
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 18px;
    padding: 0 4px 2px 10px;
  }
  h2 {
    font-size: 12px;
    color: var(--text-muted);
  }
  .head button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .tree {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-height: 0;
    overflow-y: auto;
  }
  .item {
    display: flex;
    flex: none;
    gap: 8px;
    padding: 4px 10px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: var(--text-muted);
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }
  .item:hover,
  .head button:hover {
    background: var(--surface-hover);
  }
  .item[aria-current] {
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
  }
  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  input {
    width: 100%;
    font-size: 13px;
  }
</style>
