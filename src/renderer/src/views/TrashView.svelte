<script lang="ts">
  import type { UserTable } from '../../../shared/entities'
  import type { TrashItem } from '../../../shared/views'
  import EmptyState from '../components/EmptyState.svelte'
  import { formatDateTime } from '../format'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'

  const NAMES: Partial<Record<UserTable, string>> = {
    papers: 'Paper',
    highlights: 'Highlight',
    notes: 'Note',
    projects: 'Project',
    collections: 'Collection',
    tags: 'Tag',
    custom_fields: 'Field',
    matrices: 'Matrix',
    saved_searches: 'Saved search',
    report_templates: 'Report template',
    files: 'PDF'
  }
  const items = new LiveQuery<TrashItem[]>(
    () => window.whylight.trash.list(),
    Object.keys(NAMES) as UserTable[],
    []
  )

  const restore = (chosen: TrashItem[]): Promise<unknown> =>
    run('trash.restore', { items: chosen.map(({ table, id }) => ({ table, id })) })
</script>

<div class="view">
  <header class="view-header">
    <h1>Trash</h1>
    {#if items.value.length > 1}
      <button class="button" onclick={() => void restore(items.value)}>Restore all</button>
    {/if}
  </header>
  {#if items.value.length === 0 && items.loaded}
    <EmptyState title="The trash is empty">
      <p>Deleted papers, highlights and notes wait here until you want them back.</p>
    </EmptyState>
  {/if}
  <ul>
    {#each items.value as item (item.id)}
      <li>
        <span class="type">{NAMES[item.table]}</span>
        <span class="label">
          {item.label.replace(/\s+/g, ' ')}
          {#if item.context}<span class="muted">in {item.context}</span>{/if}
        </span>
        <time class="muted" datetime={item.deletedAt}>{formatDateTime(item.deletedAt)}</time>
        <button class="button" onclick={() => void restore([item])}>Restore</button>
      </li>
    {/each}
  </ul>
</div>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 90px 1fr auto auto;
    align-items: center;
    gap: 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .type {
    font-size: 12px;
    color: var(--text-muted);
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
