<script lang="ts">
  import type { ReadThrough } from '../../../shared/entities'
  import NewReadThrough from './NewReadThrough.svelte'
  import { readThroughLabel } from './read-throughs'

  interface Props {
    paperId: string
    readThroughs: ReadThrough[]
    hidden: string[]
    ontoggle: (readThroughId: string) => void
  }
  const { paperId, readThroughs, hidden, ontoggle }: Props = $props()
</script>

<section aria-label="Read-throughs">
  {#if readThroughs.length > 1}
    {#each readThroughs as readThrough, index (readThrough.id)}
      <label title={readThrough.purpose ?? undefined}>
        <input
          type="checkbox"
          checked={!hidden.includes(readThrough.id)}
          onchange={() => ontoggle(readThrough.id)}
        />
        {readThroughLabel(readThrough)}
        {#if index === readThroughs.length - 1}<span class="muted">now</span>{/if}
      </label>
    {/each}
  {/if}
  <NewReadThrough {paperId} />
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 13px;
  }
  label {
    display: flex;
    gap: 7px;
  }
</style>
