<script lang="ts">
  import { plural } from '../../../shared/text'
  import type { TagSummary } from '../../../shared/views'
  import { liveTags } from '../organize/queries'
  import { run, undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const tags = liveTags()

  function rename(tag: TagSummary, input: HTMLInputElement): void {
    const name = input.value.trim()
    if (name) void run('tag.update', { id: tag.id, patch: { name } })
    else input.value = tag.name
  }

  async function remove(id: string): Promise<void> {
    await run('tag.remove', { id })
    toasts.show('Tag deleted', undoAction)
  }
</script>

{#if tags.value.length > 0}
  <section>
    <h2>Tags</h2>
    <p class="muted">
      Slashes nest tags: method/graphs is inside method. Renaming to a tag that exists joins them.
    </p>
    {#each tags.value as tag (tag.id)}
      <div class="tag">
        <input
          type="text"
          aria-label="Name"
          value={tag.name}
          onchange={({ currentTarget }) => rename(tag, currentTarget)}
        />
        <span class="muted">
          {plural(tag.paperCount, 'paper')}, {plural(tag.highlightCount, 'highlight')}
        </span>
        <button class="link-button danger" onclick={() => void remove(tag.id)}>Delete</button>
      </div>
    {/each}
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tag {
    display: grid;
    grid-template-columns: 240px 1fr 70px;
    align-items: center;
    gap: 12px;
  }
  .danger {
    color: var(--danger);
  }
</style>
