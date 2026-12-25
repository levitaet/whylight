<script lang="ts">
  import Ellipsis from '@lucide/svelte/icons/ellipsis'
  import type { Highlight } from '../../../shared/entities'
  import type { ClipView, LinkView } from '../../../shared/research'
  import type { HighlightExtras } from '../../../shared/views'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import ItemHistory from '../components/ItemHistory.svelte'
  import KindIcon from '../components/KindIcon.svelte'
  import { run } from '../stores/history.svelte'
  import TagInput from '../organize/TagInput.svelte'
  import ClipCard from '../research/ClipCard.svelte'
  import LinkList from '../research/LinkList.svelte'
  import LinkPicker from '../research/LinkPicker.svelte'
  import { kinds } from '../stores/kinds.svelte'
  import QuestionAnswer from './QuestionAnswer.svelte'

  interface Props {
    highlight: Highlight
    extras?: HighlightExtras
    links: LinkView[]
    clips: ClipView[]
    isSelected: boolean
    isFaded?: boolean
    onselect: () => void
    onmove: () => void
    ondelete: () => void
  }
  const {
    highlight,
    extras,
    links,
    clips,
    isSelected,
    isFaded = false,
    onselect,
    onmove,
    ondelete
  }: Props = $props()

  let showsHistory = $state(false)
  let isLinking = $state(false)
  const kind = $derived(kinds.byId(highlight.kindId))
  const isOrphan = $derived(highlight.anchorState === 'orphan')

  function scrollWhenSelected(
    element: HTMLElement,
    selected: boolean
  ): { update(s: boolean): void } {
    const update = (isNowSelected: boolean): void => {
      if (isNowSelected) element.scrollIntoView({ block: 'nearest' })
    }
    update(selected)
    return { update }
  }
</script>

<article
  class:selected={isSelected}
  class:faded={isFaded}
  style:--color={highlight.color ?? kind.color}
  use:scrollWhenSelected={isSelected}
>
  <button class="quote" onclick={onselect} title={isOrphan ? undefined : 'Show in the paper'}>
    <span class="kind"><KindIcon icon={kind.icon} size={14} />{kind.name}</span>
    <span class="page">p. {highlight.page}</span>
    <span class="text">
      {highlight.quoteExact.replace(/\s+/g, ' ') || 'Area highlight'}
    </span>
  </button>

  {#if highlight.anchorState === 'moved'}
    <p class="note">Found in a new place after the PDF changed.</p>
  {/if}

  <AutoTextarea
    label="Reason"
    value={highlight.reason}
    placeholder={kind.hint}
    enterSaves
    onsave={(reason) => void run('highlight.update', { id: highlight.id, patch: { reason } })}
  />

  {#if kind.isQuestion}
    <QuestionAnswer {highlight} answeredBy={extras?.answeredBy ?? null} />
  {/if}
  {#if isSelected || extras?.tags.length}
    <TagInput target="highlight" id={highlight.id} tags={extras?.tags ?? []} />
  {/if}

  {#if links.length > 0}<LinkList {links} />{/if}
  {#each clips as clip (clip.id)}
    <ClipCard
      {clip}
      maxWidth={290}
      ondetach={() =>
        void run('clip.file', { id: clip.id, highlightId: highlight.id, isFiled: false })}
    />
  {/each}

  <details>
    <summary aria-label="More actions" title="More actions"><Ellipsis size={16} /></summary>
    <div class="actions">
      <button class="link-button" onclick={onmove}>
        {isOrphan ? 'Attach to new text' : 'Change the range'}
      </button>
      <button class="link-button" onclick={() => (isLinking = true)}>Link to…</button>
      <button class="link-button" onclick={() => (showsHistory = !showsHistory)}>History</button>
      <button class="link-button danger" onclick={ondelete}>Delete</button>
    </div>
    {#if showsHistory}<ItemHistory table="highlights" id={highlight.id} />{/if}
  </details>
</article>
{#if isLinking}
  <LinkPicker from={{ type: 'highlight', id: highlight.id }} onclose={() => (isLinking = false)} />
{/if}

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-left: 4px solid var(--color);
    border-radius: var(--radius-small);
  }
  article.selected {
    border-color: var(--color);
    box-shadow: 0 0 0 1px var(--color);
  }
  article.faded:not(.selected) .quote {
    opacity: 0.75;
  }
  .quote {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 8px;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .kind {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
  }
  .page {
    font-size: 12px;
    color: var(--text-muted);
  }
  .text {
    grid-column: 1 / -1;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    overflow: hidden;
    font-family: var(--font-reading);
    color: var(--text-muted);
  }
  article :global(textarea) {
    border-color: transparent;
    padding-inline: 6px;
    margin-inline: -6px;
    width: calc(100% + 12px);
  }
  article :global(textarea:hover),
  article :global(textarea:focus) {
    border-color: var(--border-strong);
  }
  .note {
    font-size: 12px;
    color: var(--accent);
  }
  summary {
    display: flex;
    justify-content: flex-end;
    list-style: none;
    cursor: pointer;
    color: var(--text-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    padding-top: 4px;
    font-size: 13px;
  }
  .danger {
    color: var(--danger);
  }
</style>
