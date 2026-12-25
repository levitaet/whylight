<script lang="ts">
  import type { Highlight } from '../../../shared/entities'
  import { kinds } from '../stores/kinds.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import Dialog from './Dialog.svelte'
  import KindIcon from './KindIcon.svelte'

  interface Props {
    title: string
    /** Only highlights in this paper. */
    paperId: string
    onpick: (highlightId: string) => void
    onclose: () => void
  }
  const { title, paperId, onpick, onclose }: Props = $props()

  const highlights = new LiveQuery<Highlight[]>(
    () => window.whylight.highlights.list(paperId),
    ['highlights'],
    []
  )
  let filter = $state('')
  const shown = $derived(
    highlights.value.filter(({ reason, quoteExact }) =>
      `${reason} ${quoteExact}`.toLowerCase().includes(filter.trim().toLowerCase())
    )
  )
  const focus = (element: HTMLElement): void => element.focus()
</script>

<Dialog {title} {onclose}>
  <input
    type="text"
    aria-label="Filter highlights"
    placeholder="Filter highlights"
    bind:value={filter}
    use:focus
  />
  <ul>
    {#each shown as { id, kindId, color, page, reason, quoteExact } (id)}
      {@const kind = kinds.byId(kindId)}
      <li>
        <button style:--color={color ?? kind.color} onclick={() => onpick(id)}>
          <span class="muted"><KindIcon icon={kind.icon} size={13} />{kind.name}, p. {page}</span>
          <span class="text">{reason || quoteExact || 'Area highlight'}</span>
        </button>
      </li>
    {:else}
      {#if highlights.loaded}
        <li class="muted">
          {filter ? 'Nothing found.' : 'This paper has no highlights yet.'}
        </li>
      {/if}
    {/each}
  </ul>
  {#snippet actions()}<button class="button" onclick={onclose}>Cancel</button>{/snippet}
</Dialog>

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    height: 45vh;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }
  li button {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 4px 10px;
    border: 0;
    border-left: 4px solid var(--color);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  li button:hover {
    background: var(--surface-hover);
  }
  button .muted {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
  .text {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
</style>
