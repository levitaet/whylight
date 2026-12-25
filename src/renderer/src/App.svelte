<script lang="ts">
  import ImportStatus from './components/ImportStatus.svelte'
  import Sidebar from './components/Sidebar.svelte'
  import Toasts from './components/Toasts.svelte'
  import { history } from './stores/history.svelte'
  import { importer } from './stores/importer.svelte'
  import { jobs } from './stores/jobs.svelte'
  import { kinds } from './stores/kinds.svelte'
  import { navigation } from './stores/navigation.svelte'
  import { settings } from './stores/settings.svelte'
  import { shortcuts } from './stores/shortcuts.svelte'
  import { tagNames } from './stores/tag-names.svelte'
  import { toasts } from './stores/toasts.svelte'
  import ComparisonsView from './views/ComparisonsView.svelte'
  import ComparisonView from './views/ComparisonView.svelte'
  import LibraryView from './views/LibraryView.svelte'
  import NotesView from './views/NotesView.svelte'
  import PaperView from './views/PaperView.svelte'
  import PersonView from './views/PersonView.svelte'
  import ProjectsView from './views/ProjectsView.svelte'
  import ProjectView from './views/ProjectView.svelte'
  import ReaderView from './views/ReaderView.svelte'
  import SearchView from './views/SearchView.svelte'
  import SettingsView from './views/SettingsView.svelte'
  import TrashView from './views/TrashView.svelte'
  import VenueView from './views/VenueView.svelte'

  importer.connect()
  Promise.all([
    history.connect(),
    settings.connect(),
    kinds.connect(),
    jobs.connect(),
    tagNames.connect()
  ]).catch((error) => toasts.error(error))

  const route = $derived(navigation.route)
  let isDropping = $state(false)

  $effect(() => {
    document.documentElement.dataset.theme = settings.theme
  })

  $effect(() =>
    shortcuts.register([
      { keys: 'Ctrl+Z', label: 'Undo', group: 'Everywhere', run: () => void history.undo() },
      { keys: 'Ctrl+Y', label: 'Redo', group: 'Everywhere', run: () => void history.redo() },
      { keys: 'Ctrl+Shift+Z', label: 'Redo', group: 'Everywhere', run: () => void history.redo() },
      {
        keys: 'Ctrl+K',
        label: 'Search everything',
        group: 'Everywhere',
        run: () => navigation.go({ name: 'search' })
      },
      { keys: 'Alt+Left', label: 'Back', group: 'Everywhere', run: () => navigation.back() },
      { keys: 'Alt+Right', label: 'Forward', group: 'Everywhere', run: () => navigation.forward() }
    ])
  )

  const carriesFiles = (event: DragEvent): boolean =>
    event.dataTransfer?.types.includes('Files') ?? false

  function ondragover(event: DragEvent): void {
    if (!carriesFiles(event)) return
    event.preventDefault()
    isDropping = true
  }

  function ondrop(event: DragEvent): void {
    if (!carriesFiles(event)) return
    event.preventDefault()
    isDropping = false
    if (event.dataTransfer) void importer.importDropped(event.dataTransfer.files)
  }

  function ondragleave(event: DragEvent): void {
    // Only when the pointer leaves the window, not when it crosses elements.
    if (!event.relatedTarget) isDropping = false
  }
</script>

<svelte:window onkeydown={(event) => shortcuts.handle(event)} {ondragover} {ondragleave} {ondrop} />

<div class="app">
  <!-- Reading comes first: a PDF has the window to itself. -->
  {#if route.name !== 'reader' && route.name !== 'notes'}<Sidebar />{/if}
  <main>
    {#if route.name === 'library'}
      {#key route}<LibraryView collectionId={route.collectionId} />{/key}
    {:else if route.name === 'reader'}
      {#key route}
        <ReaderView
          paperId={route.paperId}
          highlightId={route.highlightId}
          passage={route.passage}
        />
      {/key}
    {:else if route.name === 'paper'}
      {#key route}<PaperView paperId={route.paperId} />{/key}
    {:else if route.name === 'person'}
      {#key route}<PersonView personId={route.personId} />{/key}
    {:else if route.name === 'venue'}
      {#key route}<VenueView venueId={route.venueId} />{/key}
    {:else if route.name === 'search'}
      {#key route}<SearchView initial={route.query} />{/key}
    {:else if route.name === 'projects'}
      <ProjectsView />
    {:else if route.name === 'project'}
      {#key route}<ProjectView projectId={route.projectId} />{/key}
    {:else if route.name === 'comparisons'}
      <ComparisonsView />
    {:else if route.name === 'comparison'}
      {#key route}<ComparisonView matrixId={route.matrixId} />{/key}
    {:else if route.name === 'notes'}
      {#key route}
        <NotesView fileId={route.fileId} clipId={route.clipId} passage={route.passage} />
      {/key}
    {:else if route.name === 'trash'}
      <TrashView />
    {:else}
      <SettingsView />
    {/if}
  </main>
</div>
{#if isDropping}<div class="drop">Drop to add to your library</div>{/if}
<ImportStatus />
<Toasts />

<style>
  .app {
    display: flex;
    height: 100%;
  }
  main {
    flex: 1;
    min-width: 0;
  }
  .drop {
    position: fixed;
    inset: 12px;
    display: grid;
    place-items: center;
    border: 3px dashed var(--accent);
    border-radius: 16px;
    background: color-mix(in srgb, var(--accent-soft) 85%, transparent);
    font: 600 24px/1.3 var(--font-reading);
    pointer-events: none;
    z-index: 80;
  }
</style>
