<script lang="ts">
  import type { Highlight, ReadThrough } from '../../../shared/entities'
  import Dialog from '../components/Dialog.svelte'
  import HighlightList from '../components/HighlightList.svelte'
  import { readThroughLabel } from '../reader/read-throughs'

  interface Props {
    readThroughs: ReadThrough[]
    highlights: Highlight[]
    onclose: () => void
  }
  const { readThroughs, highlights, onclose }: Props = $props()

  // The two latest, until the user picks others.
  // svelte-ignore state_referenced_locally
  let sides = $state(readThroughs.slice(-2).map(({ id }) => id))
</script>

<Dialog title="Compare read-throughs" isWide {onclose}>
  <div class="sides">
    {#each sides as side, index (index)}
      {@const readThrough = readThroughs.find(({ id }) => id === side)}
      {@const own = highlights.filter(({ readThroughId }) => readThroughId === side)}
      <section>
        <select aria-label={index === 0 ? 'First' : 'Second'} bind:value={sides[index]}>
          {#each readThroughs as option (option.id)}
            <option value={option.id}>{readThroughLabel(option)}</option>
          {/each}
        </select>
        {#if readThrough?.purpose}<p>{readThrough.purpose}</p>{/if}
        {#if readThrough?.takeaway}<p class="takeaway">{readThrough.takeaway}</p>{/if}
        {#if own.length > 0}
          <HighlightList highlights={own} />
        {:else}
          <p class="muted">No highlights</p>
        {/if}
      </section>
    {/each}
  </div>
  {#snippet actions()}<button class="button" onclick={onclose}>Close</button>{/snippet}
</Dialog>

<style>
  .sides {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    max-height: 60vh;
    overflow-y: auto;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  .takeaway {
    font-family: var(--font-reading);
  }
</style>
