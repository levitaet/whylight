<script lang="ts">
  import Dices from '@lucide/svelte/icons/dices'
  import {
    hasFilters,
    isEmptyQuery,
    type FacetId,
    type SearchQuery,
    type SearchResults
  } from '../../../shared/search'
  import { plural } from '../../../shared/text'
  import EmptyState from '../components/EmptyState.svelte'
  import FacetList from '../search/FacetList.svelte'
  import HandwritingHint from '../search/HandwritingHint.svelte'
  import SavedSearches from '../search/SavedSearches.svelte'
  import SearchGroupCard from '../search/SearchGroupCard.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { shortcuts } from '../stores/shortcuts.svelte'
  import { toasts } from '../stores/toasts.svelte'

  /** What to look for at first. Coming back here restores what was there instead. */
  const { initial }: { initial?: SearchQuery } = $props()

  const PAGE_SIZE = 40
  const TYPING_PAUSE_MS = 150

  // svelte-ignore state_referenced_locally
  const start = navigation.recall<SearchQuery>('query', initial ?? { text: '', filters: {} })
  let text = $state(start.text)
  /** Follows `text` after a short pause. */
  let query = $state.raw<SearchQuery>(start)
  let limit = $state(navigation.recall('limit', PAGE_SIZE))
  let input = $state<HTMLInputElement>()

  const results = new LiveQuery<SearchResults | null>(
    () => window.whylight.search.query(query, limit),
    [
      'papers',
      'files',
      'highlights',
      'notes',
      'clips',
      'paper_authors',
      'people',
      'venues',
      'tags',
      'paper_tags',
      'highlight_tags',
      'projects',
      'project_papers',
      'collections',
      'collection_papers',
      'highlight_kinds',
      'read_throughs'
    ],
    null
  )

  $effect(() => navigation.remember('query', query))
  $effect(() => navigation.remember('limit', limit))
  $effect(() => {
    const typed = text
    const timer = setTimeout(() => {
      if (typed !== query.text) ask({ ...query, text: typed })
    }, TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
  })
  $effect(() =>
    shortcuts.register([
      { keys: 'Ctrl+F', label: 'Search', group: 'Search', run: () => input?.select() },
      { keys: 'R', label: 'Random highlight', group: 'Search', run: () => void openRandom() }
    ])
  )

  function ask(next: SearchQuery): void {
    query = next
    limit = PAGE_SIZE
  }

  function openSaved(saved: SearchQuery): void {
    text = saved.text
    ask(saved)
  }

  function toggle(facet: FacetId, value: string): void {
    const chosen = query.filters[facet] ?? []
    const values = chosen.includes(value)
      ? chosen.filter((other) => other !== value)
      : [...chosen, value]
    ask({ text, filters: { ...query.filters, [facet]: values } })
  }

  async function openRandom(): Promise<void> {
    try {
      const highlight = await window.whylight.search.random(query)
      if (highlight) navigation.go({ name: 'reader', ...highlight })
      else toasts.show('There are no highlights here')
    } catch (error) {
      toasts.error(error)
    }
  }

  const focus = (element: HTMLElement): void => element.focus()

  // The results arrive after the page, so the scroll position can only come back then.
  const savedScroll = navigation.recall('scroll', 0)
  let list = $state<HTMLElement>()
  let hasRestored = false
  $effect(() => {
    if (hasRestored || !results.loaded || !list) return
    hasRestored = true
    list.scrollTop = savedScroll
  })
</script>

<div class="search">
  <aside aria-label="Filters">
    <SavedSearches {query} onopen={openSaved} />
    {#if hasFilters(query)}
      <button class="link-button clear" onclick={() => ask({ text, filters: {} })}>
        Clear filters
      </button>
    {/if}
    <FacetList facets={results.value?.facets ?? []} ontoggle={toggle} />
  </aside>

  <div
    class="results"
    bind:this={list}
    onscroll={(event) => navigation.remember('scroll', event.currentTarget.scrollTop)}
  >
    <header>
      <input
        type="search"
        aria-label="Search"
        placeholder="Search papers, highlights, reasons and notes"
        bind:this={input}
        bind:value={text}
        use:focus
      />
      <button class="button" title="Random highlight (R)" onclick={() => void openRandom()}>
        <Dices size={16} /> Random highlight
      </button>
    </header>

    {#if results.value}
      {@const { groups, paperCount, highlightCount, corrections, notesToCheck } = results.value}
      <p class="muted count" role="status">
        {plural(paperCount, 'paper')}, {plural(highlightCount, 'highlight')}
      </p>
      {#each corrections as { typed, used } (typed)}
        <p class="correction">Nothing has “{typed}”. Showing {used.join(', ')} instead.</p>
      {/each}
      {#each groups as group (group.paperId)}<SearchGroupCard {group} {query} />{/each}
      {#if paperCount > groups.length}
        <button class="button more" onclick={() => (limit += PAGE_SIZE)}>Show more papers</button>
      {/if}
      {#if paperCount === 0}
        <EmptyState title={isEmptyQuery(query) ? 'Your library is empty' : 'Nothing found'}>
          {#if hasFilters(query)}
            <button class="button" onclick={() => ask({ text, filters: {} })}>Clear filters</button>
          {/if}
        </EmptyState>
      {/if}
      {#if notesToCheck.length > 0}<HandwritingHint files={notesToCheck} />{/if}
    {/if}
  </div>
</div>

<style>
  .search {
    display: flex;
    height: 100%;
  }
  aside {
    width: 232px;
    flex: none;
    padding: 24px 16px;
    overflow-y: auto;
    border-right: 1px solid var(--border);
  }
  .clear {
    margin-bottom: 14px;
    font-size: 13px;
  }
  .results {
    flex: 1;
    min-width: 0;
    padding: 20px 32px 64px;
    overflow-y: auto;
  }
  .results > :global(*) {
    max-width: 820px;
  }
  header {
    display: flex;
    gap: 10px;
  }
  header input {
    flex: 1;
    padding: 8px 12px;
    font-size: 15px;
  }
  .count {
    margin-top: 10px;
    font-size: 13px;
  }
  .correction {
    margin-top: 6px;
  }
  .more {
    margin-top: 18px;
  }
</style>
