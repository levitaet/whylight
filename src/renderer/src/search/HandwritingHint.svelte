<script lang="ts">
  import PenLine from '@lucide/svelte/icons/pen-line'
  import type { NotesFile } from '../../../shared/search'
  import { navigation } from '../stores/navigation.svelte'

  const { files }: { files: NotesFile[] } = $props()

  const MAX_SHOWN = 5
</script>

<aside aria-label="Handwritten notes to check">
  <PenLine size={18} />
  <div>
    <p>
      It may be in your handwritten notes. Handwriting is sometimes recognized wrongly, so a look
      through them can help.
    </p>
    <ul>
      {#each files.slice(0, MAX_SHOWN) as { fileId, name, paperTitle } (fileId)}
        <li>
          <button class="link-button" onclick={() => navigation.go({ name: 'notes', fileId })}>
            {name.replace(/\.pdf$/i, '')}
          </button>
          <span class="muted">{paperTitle}</span>
        </li>
      {/each}
    </ul>
    {#if files.length > MAX_SHOWN}
      <p class="muted">and {files.length - MAX_SHOWN} more, on the pages of their papers</p>
    {/if}
  </div>
</aside>

<style>
  aside {
    display: flex;
    gap: 12px;
    margin-top: 20px;
    padding: 12px 16px;
    border-radius: var(--radius);
    background: var(--surface-sunken);
  }
  aside > :global(svg) {
    flex: none;
    margin-top: 1px;
    color: var(--text-muted);
  }
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
  }
</style>
