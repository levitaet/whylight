<script lang="ts">
  import { navigation } from '../stores/navigation.svelte'

  interface Entry {
    id: string
    title: string
    detail: string
  }
  const { papers }: { papers: Entry[] } = $props()
</script>

<ul>
  {#each papers as { id, title, detail } (id)}
    <li>
      <button onclick={() => navigation.go({ name: 'paper', paperId: id })}>{title}</button>
      <span class="muted">{detail}</span>
    </li>
  {:else}
    <li class="muted">No papers in your library.</li>
  {/each}
</ul>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  button {
    padding: 0;
    border: 0;
    background: none;
    font: 500 15px/1.4 var(--font-reading);
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    color: var(--accent);
  }
</style>
