<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import type { PaperSummary } from '../../../shared/views'
  import EmptyState from '../components/EmptyState.svelte'
  import PaperTable from '../components/PaperTable.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { importer } from '../stores/importer.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { shortcuts } from '../stores/shortcuts.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import { plural } from '../../../shared/text'
  import { matchesFilter } from '../paper-filter'

  const papers = new LiveQuery<PaperSummary[]>(
    () => window.whylight.library.list(),
    ['papers', 'files', 'highlights', 'paper_authors', 'venues'],
    []
  )
  let filter = $state(navigation.recall('filter', ''))
  let selected = $state<string[]>([])
  let filterInput = $state<HTMLInputElement>()

  const shown = $derived(papers.value.filter((paper) => matchesFilter(paper, filter)))

  $effect(() => navigation.remember('filter', filter))
  $effect(() =>
    shortcuts.register([
      {
        keys: 'Ctrl+F',
        label: 'Filter papers',
        group: 'Library',
        run: () => filterInput?.focus()
      },
      {
        keys: 'Ctrl+O',
        label: 'Add papers',
        group: 'Library',
        run: () => void importer.importChosen()
      },
      {
        keys: 'Delete',
        label: 'Delete selected papers',
        group: 'Library',
        run: () => void remove(selected)
      }
    ])
  )

  async function remove(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await run('paper.remove', { ids })
    selected = []
    toasts.show(`Deleted ${plural(ids.length, 'paper')}`, undoAction)
  }

  async function toggleKeepCopy(ids: string[]): Promise<void> {
    const keepCopy = !papers.value.filter(({ id }) => ids.includes(id)).every((p) => p.keepCopy)
    await run('paper.update', { ids, patch: { keepCopy } })
  }
</script>

<div class="library">
  <header>
    <h1>Library</h1>
    {#if selected.length > 0}
      <span class="muted">{plural(selected.length, 'paper')} selected</span>
      <button class="button" onclick={() => void toggleKeepCopy(selected)}>
        Keep a copy in backups
      </button>
      <button class="button danger" onclick={() => void remove(selected)}>Delete</button>
    {/if}
    <span class="gap"></span>
    <input
      type="search"
      placeholder="Filter by title, author or year"
      aria-label="Filter papers"
      bind:this={filterInput}
      bind:value={filter}
    />
    <button class="button primary" onclick={() => void importer.importChosen()}>
      <Plus size={16} /> Add papers
    </button>
  </header>

  {#if papers.value.length > 0}
    <PaperTable
      papers={shown}
      bind:selected
      onopen={(paperId) => navigation.go({ name: 'reader', paperId })}
    />
    {#if shown.length === 0}<EmptyState title="No papers match “{filter}”" />{/if}
  {:else if papers.loaded}
    <EmptyState title="Drop PDFs here to start your library">
      <p>Whylight copies them into its own folder and leaves the originals alone.</p>
      <button class="button primary" onclick={() => void importer.importChosen()}>
        Choose PDFs
      </button>
    </EmptyState>
  {/if}
</div>

<style>
  .library {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 20px 24px 14px;
  }
  .gap {
    flex: 1;
  }
  input {
    width: 260px;
  }
</style>
