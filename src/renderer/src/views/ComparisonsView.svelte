<script lang="ts">
  import EmptyState from '../components/EmptyState.svelte'
  import { formatDate } from '../format'
  import { createMatrix } from '../research/create-matrix'
  import { liveMatrices } from '../research/queries'
  import { navigation } from '../stores/navigation.svelte'

  const matrices = liveMatrices()
  let name = $state('')

  function create(event: SubmitEvent): void {
    event.preventDefault()
    if (name.trim()) void createMatrix(name, { type: 'all' })
  }
</script>

<div class="view">
  <header class="view-header">
    <h1>Compare</h1>
    <form onsubmit={create}>
      <input
        type="text"
        aria-label="New comparison"
        placeholder="New comparison"
        bind:value={name}
      />
      <button class="button primary" disabled={!name.trim()}>Create</button>
    </form>
  </header>
  <ul>
    {#each matrices.value as { id, name: title, updatedAt } (id)}
      <li>
        <button onclick={() => navigation.go({ name: 'comparison', matrixId: id })}>
          <span class="name">{title}</span>
          <span class="muted">Changed {formatDate(updatedAt)}</span>
        </button>
      </li>
    {/each}
  </ul>
  {#if matrices.loaded && matrices.value.length === 0}
    <EmptyState title="See papers side by side">
      <p>Papers are the rows. The columns are facts about them and your own fields.</p>
    </EmptyState>
  {/if}
</div>

<style>
  form {
    display: flex;
    gap: 8px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li button {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    width: 100%;
    padding: 12px 8px;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  li button:hover {
    background: var(--surface-sunken);
  }
  .name {
    font: 600 16px/1.4 var(--font-reading);
  }
</style>
