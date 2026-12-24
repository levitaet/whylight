<script lang="ts">
  import type { UserTable } from '../../../shared/entities'
  import type { HistoryEntry } from '../../../shared/views'
  import { formatDateTime } from '../format'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'

  interface Props {
    table: UserTable
    id: string
  }
  const { table, id }: Props = $props()

  const entries = new LiveQuery<HistoryEntry[]>(
    () => window.whylight.history.ofItem(table, id),
    // svelte-ignore state_referenced_locally
    [table],
    []
  )

  const wordings = ({ changes }: HistoryEntry): string[] =>
    changes.flatMap(({ after }) =>
      typeof after === 'string' && after.includes(' ') ? [after] : []
    )
</script>

<ol>
  {#each entries.value as entry, index (entry.seq)}
    <li>
      <span>{entry.label}</span>
      <time class="muted" datetime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
      {#if index > 0}
        <button
          class="link-button"
          onclick={() => void run('history.restoreVersion', { table, id, seq: entry.seq })}
          >Go back to this</button
        >
      {/if}
      {#each wordings(entry) as text (text)}<blockquote>{text}</blockquote>{/each}
    </li>
  {/each}
</ol>

<style>
  ol {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
    font-size: 12px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
  }
  blockquote {
    flex-basis: 100%;
    margin: 0;
    padding-left: 8px;
    border-left: 2px solid var(--border-strong);
    color: var(--text-muted);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
</style>
