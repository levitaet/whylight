<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import type { PaperSummary } from '../../../shared/views'
  import EmptyState from '../components/EmptyState.svelte'
  import PaperTable from '../components/PaperTable.svelte'
  import { flattenCollections } from '../organize/collection-tree'
  import CollectionActions from '../organize/CollectionActions.svelte'
  import OrganizeDialog from '../organize/OrganizeDialog.svelte'
  import { liveCollections } from '../organize/queries'
  import { run, undoAction } from '../stores/history.svelte'
  import ZoteroImport from '../settings/ZoteroImport.svelte'
  import { importer } from '../stores/importer.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { shortcuts } from '../stores/shortcuts.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import { plural } from '../../../shared/text'
  import { matchesFilter, needsMetadata } from '../paper-filter'

  const { collectionId }: { collectionId?: string } = $props()

  const collections = liveCollections()
  const nodes = $derived(flattenCollections(collections.value))
  const collection = $derived(nodes.find(({ id }) => id === collectionId))

  const papers = new LiveQuery<PaperSummary[]>(
    () => window.whylight.library.list(),
    ['papers', 'files', 'highlights', 'paper_authors', 'venues'],
    []
  )
  let filter = $state(navigation.recall('filter', ''))
  let selected = $state<string[]>([])
  let isOrganizing = $state(false)
  let filterInput = $state<HTMLInputElement>()

  let onlyNeedsMetadata = $state(navigation.recall('needsMetadata', false))

  const needing = $derived(papers.value.filter(needsMetadata).length)
  const shown = $derived(
    papers.value.filter(
      (paper) =>
        matchesFilter(paper, filter) &&
        (!collectionId || collection?.paperIds.has(paper.id)) &&
        // The switch disappears with the last such paper, so it must not hide the rest.
        (!onlyNeedsMetadata || needing === 0 || needsMetadata(paper))
    )
  )

  $effect(() => navigation.remember('filter', filter))
  $effect(() => navigation.remember('needsMetadata', onlyNeedsMetadata))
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
        keys: 'G',
        label: 'Organize selected papers',
        group: 'Library',
        run: () => (isOrganizing = selected.length > 0)
      },
      { keys: 'I', label: 'Paper details', group: 'Library', run: showDetails },
      {
        keys: 'Delete',
        label: 'Delete selected papers',
        group: 'Library',
        run: () => void remove(selected)
      }
    ])
  )

  function showDetails(): void {
    if (selected.length === 1) navigation.go({ name: 'paper', paperId: selected[0] })
  }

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
    <h1>{collection?.name ?? 'Library'}</h1>
    {#if selected.length > 0}
      <span class="muted">{plural(selected.length, 'paper')} selected</span>
      {#if selected.length === 1}
        <button class="button" title="Paper details (I)" onclick={showDetails}>Details</button>
      {/if}
      <button
        class="button"
        title="Projects, collections, tags and status (G)"
        onclick={() => (isOrganizing = true)}
      >
        Organize
      </button>
      <button class="button" onclick={() => void toggleKeepCopy(selected)}>
        Keep a copy in backups
      </button>
      <button class="button danger" onclick={() => void remove(selected)}>Delete</button>
    {/if}
    <span class="gap"></span>
    {#if needing > 0}
      <label class="needs">
        <input type="checkbox" bind:checked={onlyNeedsMetadata} /> Needs metadata ({needing})
      </label>
    {/if}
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

  {#if collection}<CollectionActions {collection} {nodes} />{/if}

  {#if papers.value.length > 0}
    <PaperTable
      papers={shown}
      bind:selected
      onopen={(paperId) => navigation.go({ name: 'reader', paperId })}
    />
    {#if shown.length === 0}
      {#if filter}
        <EmptyState title="No papers match “{filter}”" />
      {:else}
        <EmptyState title="No papers here yet">
          <p>Select papers in the library, then choose Organize.</p>
        </EmptyState>
      {/if}
    {/if}
  {:else if papers.loaded}
    <EmptyState title="Drop PDFs here to start your library">
      <p>Whylight copies them into its own folder and leaves the originals alone.</p>
      <div class="choices">
        <button class="button primary" onclick={() => void importer.importChosen()}>
          Choose PDFs
        </button>
        <ZoteroImport />
      </div>
    </EmptyState>
  {/if}
</div>
{#if isOrganizing}
  <OrganizeDialog paperIds={selected} onclose={() => (isOrganizing = false)} />
{/if}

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
  .choices {
    display: flex;
    justify-content: center;
    gap: 8px;
  }
  .gap {
    flex: 1;
  }
  .needs {
    display: flex;
    gap: 6px;
    white-space: nowrap;
  }
  input[type='search'] {
    width: 260px;
  }
</style>
