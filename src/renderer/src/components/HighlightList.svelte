<script lang="ts">
  import type { Highlight } from '../../../shared/entities'
  import { QUESTION_STATUS_LABELS } from '../../../shared/reading'
  import { kinds } from '../stores/kinds.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import KindIcon from './KindIcon.svelte'

  interface Props {
    /** With `paperTitle` when they come from different papers. */
    highlights: (Highlight & { paperTitle?: string })[]
    /** Longer lists start folded. */
    limit?: number
  }
  const { highlights, limit = 30 }: Props = $props()

  let showsAll = $state(false)
  const shown = $derived(showsAll ? highlights : highlights.slice(0, limit))
</script>

<ul>
  {#each shown as highlight (highlight.id)}
    {@const kind = kinds.byId(highlight.kindId)}
    <li style:--color={highlight.color ?? kind.color}>
      <button
        title="Show in the paper"
        onclick={() =>
          navigation.go({
            name: 'reader',
            paperId: highlight.paperId,
            highlightId: highlight.id
          })}
      >
        <span class="muted">
          <KindIcon icon={kind.icon} size={13} />
          {[kind.name, `p. ${highlight.page}`, highlight.paperTitle].filter(Boolean).join(', ')}
          {#if kind.isQuestion && highlight.questionStatus}
            <span class="flag">{QUESTION_STATUS_LABELS[highlight.questionStatus]}</span>
          {/if}
        </span>
        {#if highlight.reason}<strong>{highlight.reason}</strong>{/if}
        <q>{highlight.quoteExact.replace(/\s+/g, ' ') || 'Area highlight'}</q>
        {#if highlight.answer}<span class="answer">{highlight.answer}</span>{/if}
      </button>
    </li>
  {/each}
</ul>
{#if highlights.length > shown.length}
  <button class="link-button" onclick={() => (showsAll = true)}>
    Show all {highlights.length}
  </button>
{/if}

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  button:not(.link-button) {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 4px 12px;
    border: 0;
    border-left: 4px solid var(--color);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  button:not(.link-button):hover {
    background: var(--surface-sunken);
  }
  .muted {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
  strong {
    font-weight: 500;
  }
  .answer::before {
    content: 'Answer: ';
    color: var(--text-muted);
  }
  q {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    color: var(--text-muted);
    font-family: var(--font-reading);
  }
</style>
