<script lang="ts">
  import { foldText } from '../paper-filter'
  import Dialog from './Dialog.svelte'

  interface Entry {
    id: string
    name: string
    detail: string
  }
  interface Props {
    title: string
    /** What happens, in one sentence. */
    explanation: string
    entries: Entry[]
    onmerge: (id: string) => void
    onclose: () => void
  }
  const { title, explanation, entries, onmerge, onclose }: Props = $props()

  let filter = $state('')
  const shown = $derived(
    entries.filter(({ name }) => foldText(name).includes(foldText(filter))).slice(0, 50)
  )
</script>

<Dialog {title} {onclose}>
  <p class="muted">{explanation}</p>
  <input
    type="search"
    placeholder="Filter by name"
    aria-label="Filter by name"
    bind:value={filter}
  />
  <ul>
    {#each shown as { id, name, detail } (id)}
      <li>
        <span>{name} <span class="muted">{detail}</span></span>
        <button class="button" onclick={() => onmerge(id)}>Merge</button>
      </li>
    {:else}
      <li class="muted">No other entries match.</li>
    {/each}
  </ul>
  {#snippet actions()}<button class="button" onclick={onclose}>Cancel</button>{/snippet}
</Dialog>

<style>
  ul {
    max-height: 45vh;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
