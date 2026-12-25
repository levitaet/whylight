<script lang="ts">
  import type { SearchGroup, SearchHit, SearchQuery } from '../../../shared/search'
  import KindIcon from '../components/KindIcon.svelte'
  import { kinds } from '../stores/kinds.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import MarkedText from './MarkedText.svelte'

  interface Props {
    group: SearchGroup
    query: SearchQuery
  }
  const { group, query }: Props = $props()

  const AUTHORS_SHOWN = 3
  const OTHER_LABELS = { abstract: 'Abstract', note: 'Note', clip: 'Handwriting' }

  let all = $state.raw<SearchHit[] | null>(null)
  const { paperId } = $derived(group)
  const hits = $derived(all ?? group.hits)
  // An author who matches is shown wherever they are in the list.
  const authors = $derived(
    group.authors.filter(
      (parts, index) => index < AUTHORS_SHOWN || parts.some(({ isMatch }) => isMatch)
    )
  )
  const facts = $derived([group.venue, group.year].filter(Boolean).join(' '))

  // Answers belong to the query they were asked for.
  $effect(() => {
    void group
    all = null
  })

  async function showAll(): Promise<void> {
    try {
      all = await window.whylight.search.hitsOf($state.snapshot(query), paperId)
    } catch (error) {
      toasts.error(error)
    }
  }

  function open(hit: SearchHit): void {
    if (hit.type === 'highlight') {
      navigation.go({ name: 'reader', paperId, highlightId: hit.id })
    } else if (hit.type === 'page') {
      const { fileId, passage, isHandwritten } = hit
      navigation.go(
        isHandwritten ? { name: 'notes', fileId, passage } : { name: 'reader', paperId, passage }
      )
    } else navigation.go({ name: 'paper', paperId })
  }
</script>

<article>
  <h2>
    <button onclick={() => navigation.go({ name: 'paper', paperId })}>
      <MarkedText parts={group.title} />
    </button>
  </h2>
  {#if authors.length > 0 || facts}
    <p class="muted byline">
      {#each authors as parts, index (index)}{index > 0 ? ', ' : ''}<MarkedText
          {parts}
        />{/each}{group.authors.length > authors.length
        ? ` and ${group.authors.length - authors.length} others`
        : ''}{authors.length > 0 && facts ? ' · ' : ''}{facts}
    </p>
  {/if}
  {#if hits.length > 0}
    <ul>
      {#each hits as hit, index (index)}
        {@const kind = hit.type === 'highlight' ? kinds.byId(hit.kindId) : null}
        <li style:--color={kind?.color ?? 'var(--border-strong)'}>
          <button onclick={() => open(hit)}>
            <span class="where muted">
              {#if hit.type === 'highlight' && kind}
                <KindIcon icon={kind.icon} size={13} /> {kind.name}, p. {hit.page}
              {:else if hit.type === 'page'}
                {hit.isHandwritten ? 'Handwritten notes, page' : 'Page'} {hit.passage.page}
              {:else if hit.type !== 'highlight'}
                {OTHER_LABELS[hit.type]}
              {/if}
            </span>
            {#if hit.type === 'highlight'}
              {#if hit.comment.length > 0}
                <span class="comment"><MarkedText parts={hit.comment} /></span>
              {/if}
              <span class="quote">
                {#if hit.quote.length > 0}<MarkedText parts={hit.quote} />{:else}Area highlight{/if}
              </span>
            {:else}
              <span class="quote"><MarkedText parts={hit.excerpt} /></span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if group.moreHits > 0 && !all}
    <button class="link-button" onclick={() => void showAll()}>
      Show {group.moreHits} more in this paper
    </button>
  {/if}
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 4px;
    padding: 14px 0 16px;
    border-bottom: 1px solid var(--border);
  }
  h2 button {
    padding: 0;
    border: 0;
    background: none;
    font: 600 16px/1.4 var(--font-reading);
    text-align: left;
    cursor: pointer;
  }
  h2 button:hover {
    text-decoration: underline;
  }
  .byline {
    font-size: 13px;
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  li button {
    display: flex;
    flex-direction: column;
    gap: 1px;
    width: 100%;
    padding: 3px 12px;
    border: 0;
    border-left: 4px solid var(--color);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  li button:hover {
    background: var(--surface-sunken);
  }
  .where {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
  .comment {
    font-weight: 500;
  }
  .quote {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    color: var(--text-muted);
    font-family: var(--font-reading);
  }
  .link-button {
    margin-top: 4px;
    font-size: 13px;
  }
</style>
