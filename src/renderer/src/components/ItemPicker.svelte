<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { LinkEndType } from '../../../shared/entities'
  import type { SearchResults, TextPart } from '../../../shared/search'
  import { kinds } from '../stores/kinds.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import Dialog from './Dialog.svelte'

  export interface PickedItem {
    type: LinkEndType
    id: string
  }
  interface Props {
    title: string
    /** The item the choice is for, which can't be chosen itself. */
    excludeId: string
    onpick: (item: PickedItem) => void
    onclose: () => void
    /** Choices to make first. */
    children?: Snippet
  }
  const { title, excludeId, onpick, onclose, children }: Props = $props()

  const MAX_PAPERS = 12
  let text = $state('')
  const results = new LiveQuery<SearchResults | null>(
    () => window.whylight.search.query({ text, filters: {} }, MAX_PAPERS),
    ['papers', 'highlights'],
    null
  )

  const plain = (parts: TextPart[]): string => parts.map((part) => part.text).join('')
  const items = $derived(
    (results.value?.groups ?? [])
      .flatMap(({ paperId, title: paperTitle, hits }) => [
        { type: 'paper' as const, id: paperId, label: plain(paperTitle), detail: 'Paper' },
        ...hits.flatMap((hit) =>
          hit.type === 'highlight'
            ? {
                type: hit.type,
                id: hit.id,
                label: plain(hit.comment) || plain(hit.quote) || 'Area highlight',
                detail: `${kinds.byId(hit.kindId).name}, p. ${hit.page}`
              }
            : []
        )
      ])
      .filter(({ id }) => id !== excludeId)
  )

  const focus = (element: HTMLElement): void => element.focus()
</script>

<Dialog {title} {onclose}>
  {@render children?.()}
  <input
    type="text"
    aria-label="Find a paper or highlight"
    placeholder="Find a paper or highlight"
    bind:value={text}
    use:focus
  />
  <ul>
    {#each items as { type, id, label, detail } (id)}
      <li>
        <button class:highlight={type === 'highlight'} onclick={() => onpick({ type, id })}>
          <span class="label">{label}</span>
          <span class="muted">{detail}</span>
        </button>
      </li>
    {:else}
      {#if results.loaded}<li class="muted">Nothing found.</li>{/if}
    {/each}
  </ul>
  {#snippet actions()}<button class="button" onclick={onclose}>Cancel</button>{/snippet}
</Dialog>

<style>
  ul {
    height: 45vh;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }
  button:not(.button) {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  button:not(.button):hover {
    background: var(--surface-hover);
  }
  button.highlight:not(.button) {
    padding-left: 24px;
  }
  .label {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  .muted {
    flex: none;
    font-size: 12px;
  }
</style>
