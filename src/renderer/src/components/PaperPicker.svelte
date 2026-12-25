<script lang="ts">
  import { plural } from '../../../shared/text'
  import type { PaperSummary } from '../../../shared/views'
  import { formatAuthors } from '../format'
  import { matchesFilter } from '../paper-filter'
  import Dialog from './Dialog.svelte'

  interface Props {
    title: string
    papers: PaperSummary[]
    onpick: (paperIds: string[]) => void
    onclose: () => void
  }
  const { title, papers, onpick, onclose }: Props = $props()

  const MAX_SHOWN = 100
  let filter = $state('')
  let picked = $state<string[]>([])
  const shown = $derived(papers.filter((paper) => matchesFilter(paper, filter)).slice(0, MAX_SHOWN))
  const focus = (element: HTMLElement): void => element.focus()
</script>

<Dialog {title} {onclose}>
  <input
    type="text"
    aria-label="Filter papers"
    placeholder="Filter by title, author or year"
    bind:value={filter}
    use:focus
  />
  <div class="papers">
    {#each shown as { id, title: name, authors, year } (id)}
      <label>
        <input type="checkbox" value={id} bind:group={picked} />
        <span>
          {name}
          <span class="muted">{[formatAuthors(authors), year].filter(Boolean).join(', ')}</span>
        </span>
      </label>
    {:else}
      <p class="muted">No papers to add.</p>
    {/each}
  </div>
  {#snippet actions()}
    <button class="button" onclick={onclose}>Cancel</button>
    <button class="button primary" disabled={picked.length === 0} onclick={() => onpick(picked)}>
      Add {picked.length > 0 ? plural(picked.length, 'paper') : 'papers'}
    </button>
  {/snippet}
</Dialog>

<style>
  .papers {
    display: flex;
    flex-direction: column;
    gap: 6px;
    height: 45vh;
    overflow-y: auto;
  }
  label {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
</style>
