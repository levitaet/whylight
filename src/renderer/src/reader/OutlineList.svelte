<script lang="ts">
  import type { OutlineEntry } from './document-viewer'
  import OutlineList from './OutlineList.svelte'

  interface Props {
    entries: OutlineEntry[]
    ongo: (destination: string | unknown[]) => void
  }
  const { entries, ongo }: Props = $props()
</script>

<ul>
  {#each entries as entry, index (index)}
    <li>
      <button
        disabled={!entry.destination}
        onclick={() => entry.destination && ongo(entry.destination)}>{entry.title}</button
      >
      {#if entry.children.length > 0}<OutlineList entries={entry.children} {ongo} />{/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    margin: 0;
    padding: 0 0 0 12px;
    list-style: none;
  }
  button {
    width: 100%;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: var(--surface-hover);
  }
</style>
