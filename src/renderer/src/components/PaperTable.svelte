<script lang="ts">
  import { READING_STATUS_LABELS } from '../../../shared/reading'
  import type { PaperSummary } from '../../../shared/views'
  import { formatAuthors, formatDate } from '../format'
  import { needsMetadata } from '../paper-filter'
  import { navigation } from '../stores/navigation.svelte'
  import KindBadges from './KindBadges.svelte'

  interface Props {
    papers: PaperSummary[]
    selected: string[]
    onopen: (paperId: string) => void
  }
  let { papers, selected = $bindable(), onopen }: Props = $props()

  interface Column {
    key: string
    label: string
    valueOf: (paper: PaperSummary) => string | number
  }
  const STATUS_ORDER = Object.keys(READING_STATUS_LABELS)
  const COLUMNS: Column[] = [
    { key: 'title', label: 'Title', valueOf: ({ title }) => title },
    { key: 'authors', label: 'Authors', valueOf: ({ authors }) => authors[0] ?? '' },
    { key: 'year', label: 'Published', valueOf: ({ year }) => year ?? 0 },
    { key: 'highlights', label: 'Highlights', valueOf: ({ highlightCount }) => highlightCount },
    { key: 'status', label: 'Status', valueOf: ({ status }) => STATUS_ORDER.indexOf(status) },
    { key: 'added', label: 'Added', valueOf: ({ createdAt }) => createdAt }
  ]
  const ROW_HEIGHT = 48
  const OVERSCAN = 8

  let sort = $state(navigation.recall('sort', { key: 'added', isDescending: true }))
  let scrollTop = $state(0)
  let viewportHeight = $state(600)

  const sorted = $derived.by(() => {
    const { valueOf } = COLUMNS.find(({ key }) => key === sort.key) ?? COLUMNS[0]
    const direction = sort.isDescending ? -1 : 1
    return papers.toSorted((a, b) => {
      const [x, y] = [valueOf(a), valueOf(b)]
      const order =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y), undefined, { numeric: true })
      return order * direction
    })
  })

  // Only the rows near the window are in the page, so thousands of papers stay fast.
  const firstRow = $derived(Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN))
  const rowCount = $derived(Math.ceil(viewportHeight / ROW_HEIGHT) + 2 * OVERSCAN)
  const rows = $derived(sorted.slice(firstRow, firstRow + rowCount))

  function sortBy(key: string): void {
    const isDescending =
      sort.key === key ? !sort.isDescending : key !== 'title' && key !== 'authors'
    sort = { key, isDescending }
    navigation.remember('sort', $state.snapshot(sort))
  }

  function select(id: string, event: MouseEvent | KeyboardEvent): void {
    if (event.shiftKey && selected.length > 0) {
      const ids = sorted.map((paper) => paper.id)
      const [from, to] = [ids.indexOf(selected[0]), ids.indexOf(id)].sort((a, b) => a - b)
      selected = [selected[0], ...ids.slice(from, to + 1).filter((other) => other !== selected[0])]
    } else if (event.ctrlKey) {
      selected = selected.includes(id)
        ? selected.filter((other) => other !== id)
        : [...selected, id]
    } else {
      selected = [id]
    }
  }

  function onkeydown(event: KeyboardEvent, id: string): void {
    if (event.key === 'Enter') onopen(id)
    else if (event.key === ' ') select(id, event)
    else return
    event.preventDefault()
  }

  function restoreScroll(element: HTMLElement): void {
    element.scrollTop = navigation.recall('scroll', 0)
  }

  function onscroll(event: Event & { currentTarget: HTMLElement }): void {
    ;({ scrollTop } = event.currentTarget)
    navigation.remember('scroll', scrollTop)
  }
</script>

<div
  class="table"
  role="table"
  aria-rowcount={sorted.length}
  bind:clientHeight={viewportHeight}
  use:restoreScroll
  {onscroll}
>
  <div class="row head" role="row">
    {#each COLUMNS as { key, label } (key)}
      <button
        role="columnheader"
        aria-sort={sort.key !== key ? 'none' : sort.isDescending ? 'descending' : 'ascending'}
        onclick={() => sortBy(key)}
        >{label}{sort.key === key ? (sort.isDescending ? ' ↓' : ' ↑') : ''}</button
      >
    {/each}
  </div>
  <div class="rows" style:height="{sorted.length * ROW_HEIGHT}px">
    {#each rows as paper, index (paper.id)}
      <div
        class="row"
        class:selected={selected.includes(paper.id)}
        role="row"
        tabindex="0"
        style:transform="translateY({(firstRow + index) * ROW_HEIGHT}px)"
        onclick={(event) => select(paper.id, event)}
        ondblclick={() => onopen(paper.id)}
        onkeydown={(event) => onkeydown(event, paper.id)}
      >
        <span role="cell" class="title" title={paper.title}>
          <span class="name" class:untitled={!paper.hasTitle}>{paper.title}</span>
          {#if needsMetadata(paper)}<span class="flag">Needs metadata</span>{/if}
          {#if paper.needsPdf}<span class="flag">PDF needed</span>{/if}
          {#if paper.orphanCount > 0}
            <span class="flag" title="Highlights that aren't in this PDF">
              {paper.orphanCount} unplaced
            </span>
          {/if}
        </span>
        <span role="cell" class="muted" title={paper.authors.join(', ')}>
          {formatAuthors(paper.authors)}
        </span>
        <span role="cell" title={[paper.venue, paper.year].filter(Boolean).join(' ')}>
          {[paper.venue, paper.year].filter(Boolean).join(' ')}
        </span>
        <span role="cell">
          <KindBadges counts={paper.kindCounts} openQuestions={paper.openQuestions} />
        </span>
        <span role="cell" class="muted">
          {paper.status === 'inbox' ? '' : READING_STATUS_LABELS[paper.status]}
        </span>
        <span role="cell" class="muted">{formatDate(paper.createdAt)}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .table {
    flex: 1;
    min-height: 0;
    overflow: auto;
    border-top: 1px solid var(--border);
  }
  .rows {
    position: relative;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(200px, 3fr) minmax(120px, 1.4fr) 130px minmax(
        100px,
        1.2fr
      ) 74px 96px;
    align-items: center;
    gap: 16px;
    height: 48px;
    padding: 0 24px;
    border-bottom: 1px solid var(--border);
  }
  .rows .row {
    position: absolute;
    inset: 0 0 auto;
    cursor: default;
  }
  .rows .row:hover {
    background: var(--surface-sunken);
  }
  .rows .row.selected {
    background: var(--accent-soft);
  }
  .row:focus-visible {
    outline-offset: -2px;
  }
  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    height: 34px;
    background: var(--bg);
  }
  .head button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--text-muted);
    font-size: 12px;
    text-align: left;
    cursor: pointer;
  }
  .row > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    font: 500 15px/1.4 var(--font-reading);
  }
  .untitled {
    font-family: var(--font-ui);
    font-size: 14px;
  }
</style>
