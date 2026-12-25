<script lang="ts">
  import type { Highlight, ReadThrough } from '../../../shared/entities'
  import { plural } from '../../../shared/text'
  import type { Sitting } from '../../../shared/views'
  import EditableField from '../components/EditableField.svelte'
  import { formatDateTime, formatDuration } from '../format'
  import { readThroughLabel } from '../reader/read-throughs'
  import NewReadThrough from '../reader/NewReadThrough.svelte'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import CompareReadThroughs from './CompareReadThroughs.svelte'

  interface Props {
    paperId: string
    readThroughs: ReadThrough[]
    highlights: Highlight[]
  }
  const { paperId, readThroughs, highlights }: Props = $props()

  const sittings = new LiveQuery<Sitting[]>(() => window.whylight.reading.sittings(paperId), [], [])
  let isComparing = $state(false)

  const pages = ({ firstPage, lastPage }: Sitting): string =>
    firstPage === lastPage ? `page ${firstPage}` : `pages ${firstPage} to ${lastPage}`
  const total = $derived(sittings.value.reduce((sum, { activeSeconds }) => sum + activeSeconds, 0))
</script>

<section>
  <h2>Reading</h2>
  {#each readThroughs as readThrough (readThrough.id)}
    {@const count = highlights.filter(
      ({ readThroughId }) => readThroughId === readThrough.id
    ).length}
    <div class="read-through">
      <p>
        <strong>{readThroughLabel(readThrough)}</strong>
        <span class="muted">
          {[plural(count, 'highlight'), readThrough.purpose].filter(Boolean).join(' · ')}
        </span>
      </p>
      <EditableField
        label="Takeaway"
        placeholder="What you took from it"
        isLong
        value={readThrough.takeaway}
        onsave={(takeaway) =>
          void run('readThrough.update', { id: readThrough.id, patch: { takeaway } })}
      />
    </div>
  {/each}
  <div class="actions">
    <NewReadThrough {paperId} />
    {#if readThroughs.length > 1}
      <button class="link-button" onclick={() => (isComparing = true)}>Compare read-throughs</button
      >
    {/if}
  </div>

  {#if sittings.value.length > 0}
    <details>
      <summary>
        {plural(sittings.value.length, 'sitting')}, {formatDuration(total)} in total
      </summary>
      <ul>
        {#each sittings.value as sitting (sitting.id)}
          <li>
            <span>{formatDateTime(sitting.startedAt)}</span>
            <span class="muted">{formatDuration(sitting.activeSeconds)}, {pages(sitting)}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</section>

{#if isComparing}
  <CompareReadThroughs {readThroughs} {highlights} onclose={() => (isComparing = false)} />
{/if}

<style>
  section,
  .read-through {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .actions {
    display: flex;
    gap: 18px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    gap: 14px;
    padding: 2px 0;
  }
</style>
