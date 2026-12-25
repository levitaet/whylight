<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Highlight } from '../../../shared/entities'
  import type { ClipView, LinkView } from '../../../shared/research'
  import type { HighlightExtras } from '../../../shared/views'
  import HighlightCard from './HighlightCard.svelte'

  interface Props {
    highlights: Highlight[]
    extras: Record<string, HighlightExtras>
    /** Of the whole paper. */
    links: LinkView[]
    clips: ClipView[]
    /** The read-through whose highlights aren't faded. */
    currentReadThroughId: string | null
    selectedId: string | null
    /** Above the list. */
    header: Snippet
    onselect: (highlight: Highlight) => void
    onmove: (highlight: Highlight) => void
    ondelete: (highlight: Highlight) => void
  }
  const {
    highlights,
    extras,
    links,
    clips,
    currentReadThroughId,
    selectedId,
    header,
    onselect,
    onmove,
    ondelete
  }: Props = $props()

  const placed = $derived(highlights.filter(({ anchorState }) => anchorState !== 'orphan'))
  const orphans = $derived(highlights.filter(({ anchorState }) => anchorState === 'orphan'))
</script>

{#snippet card(highlight: Highlight)}
  <HighlightCard
    {highlight}
    extras={extras[highlight.id]}
    links={links.filter(({ here }) => here.id === highlight.id)}
    clips={clips.filter(({ highlightIds }) => highlightIds.includes(highlight.id))}
    isFaded={highlight.readThroughId !== currentReadThroughId}
    isSelected={highlight.id === selectedId}
    onselect={() => onselect(highlight)}
    onmove={() => onmove(highlight)}
    ondelete={() => ondelete(highlight)}
  />
{/snippet}

<aside aria-label="Highlights">
  {@render header()}
  {#if orphans.length > 0}
    <section class="orphans">
      <h2>Not found in this PDF ({orphans.length})</h2>
      <p class="muted">These are safe. Attach each one to its new text, or leave it here.</p>
      {#each orphans as highlight (highlight.id)}{@render card(highlight)}{/each}
    </section>
  {/if}
  {#each placed as highlight (highlight.id)}{@render card(highlight)}{/each}
  {#if highlights.length === 0}
    <p class="muted empty">
      Select text and press <kbd>1</kbd> to <kbd>9</kbd>, then write why it matters.
    </p>
  {/if}
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 340px;
    padding: 12px;
    overflow-y: auto;
    background: var(--surface-sunken);
    border-left: 1px solid var(--border);
  }
  .orphans {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border-strong);
  }
  .empty {
    padding: 32px 16px;
    text-align: center;
  }
  kbd {
    padding: 1px 6px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface);
    font: inherit;
  }
</style>
