<script lang="ts">
  import { ANSWERS_LINK_TYPE } from '../../../shared/research'
  import { liveLinkTypes } from '../research/queries'
  import { run, undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const types = liveLinkTypes()
  let name = $state('')
  let inverseName = $state('')

  async function create(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    if (!name.trim()) return
    if (await run('linkType.create', { name, inverseName })) {
      name = ''
      inverseName = ''
    }
  }

  /** `run` reports why a type in use can't be deleted. */
  async function remove(id: string): Promise<void> {
    if ((await run('linkType.remove', { id })) === null) {
      toasts.show('Link type deleted', undoAction)
    }
  }
</script>

{#snippet nameInput(id: string, key: 'name' | 'inverseName', value: string, label: string)}
  <input
    type="text"
    aria-label={label}
    {value}
    onchange={({ currentTarget }) => {
      const next = currentTarget.value.trim()
      if (next) void run('linkType.update', { id, patch: { [key]: next } })
      else currentTarget.value = value
    }}
  />
{/snippet}

<section>
  <h2>Link types</h2>
  <p class="muted">How a paper or highlight relates to another, read from each side.</p>
  {#each types.value as type (type.id)}
    <div class="type">
      {@render nameInput(type.id, 'name', type.name, 'Name')}
      {@render nameInput(type.id, 'inverseName', type.inverseName, 'From the other side')}
      {#if type.id === ANSWERS_LINK_TYPE}
        <span class="muted" title="Questions use it for their answers">Built in</span>
      {:else}
        <button class="link-button danger" onclick={() => void remove(type.id)}>Delete</button>
      {/if}
    </div>
  {/each}
  <form class="type" onsubmit={(event) => void create(event)}>
    <input type="text" aria-label="New link type" placeholder="replicates" bind:value={name} />
    <input
      type="text"
      aria-label="New link type from the other side"
      placeholder="is replicated by"
      bind:value={inverseName}
    />
    <button class="button" disabled={!name.trim()}>Add</button>
  </form>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .type {
    display: grid;
    grid-template-columns: 1fr 1fr 70px;
    align-items: center;
    gap: 8px;
  }
  .danger {
    color: var(--danger);
  }
</style>
