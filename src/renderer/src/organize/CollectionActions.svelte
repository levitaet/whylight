<script lang="ts">
  import { run, undoAction } from '../stores/history.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import { possibleParents, type CollectionNode } from './collection-tree'

  interface Props {
    collection: CollectionNode
    nodes: CollectionNode[]
  }
  const { collection, nodes }: Props = $props()

  function rename(input: HTMLInputElement): void {
    const name = input.value.trim()
    if (name) void run('collection.update', { id: collection.id, patch: { name } })
    else input.value = collection.name
  }

  async function remove(): Promise<void> {
    await run('collection.remove', { id: collection.id })
    toasts.show('Collection deleted. Its papers stay in your library.', undoAction)
    navigation.go({ name: 'library' })
  }
</script>

<div class="actions">
  <input
    type="text"
    aria-label="Name of the collection"
    value={collection.name}
    onchange={({ currentTarget }) => rename(currentTarget)}
  />
  <label class="muted">
    Inside
    <select
      value={collection.parentId ?? ''}
      onchange={({ currentTarget }) =>
        void run('collection.update', {
          id: collection.id,
          patch: { parentId: currentTarget.value || null }
        })}
    >
      <option value="">nothing</option>
      {#each possibleParents(nodes, collection.id) as { id, name } (id)}
        <option value={id}>{name}</option>
      {/each}
    </select>
  </label>
  <button class="link-button" onclick={() => void remove()}>Delete collection</button>
</div>

<style>
  .actions {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 24px 12px;
  }
  label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
</style>
