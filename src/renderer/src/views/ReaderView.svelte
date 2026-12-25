<script lang="ts">
  import { untrack } from 'svelte'
  import type { HighlightPlacement } from '../../../shared/commands'
  import type { Highlight } from '../../../shared/entities'
  import { ANSWERS_LINK_TYPE } from '../../../shared/research'
  import type { Passage } from '../../../shared/search'
  import type { HighlightExtras, PaperDetail } from '../../../shared/views'
  import EmptyState from '../components/EmptyState.svelte'
  import KindPicker from '../components/KindPicker.svelte'
  import Popover from '../components/Popover.svelte'
  import type { DocumentViewer, FindResult, OutlineEntry } from '../reader/document-viewer'
  import FindBar from '../reader/FindBar.svelte'
  import type { HighlightStyle } from '../reader/highlight-layer'
  import HighlightEditor from '../reader/HighlightEditor.svelte'
  import HighlightPanel from '../reader/HighlightPanel.svelte'
  import LayerBar from '../reader/LayerBar.svelte'
  import OutlineList from '../reader/OutlineList.svelte'
  import PdfPane, { type Point } from '../reader/PdfPane.svelte'
  import ReaderToolbar from '../reader/ReaderToolbar.svelte'
  import { liveClips, liveLinks } from '../research/queries'
  import { SittingTracker } from '../reader/sitting-tracker'
  import { run, undoAction } from '../stores/history.svelte'
  import { importer } from '../stores/importer.svelte'
  import { kinds } from '../stores/kinds.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { settings } from '../stores/settings.svelte'
  import { shortcuts, type Shortcut } from '../stores/shortcuts.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperId: string
    highlightId?: string
    /** Text to show and mark, such as a search result. */
    passage?: Passage
  }
  const props: Props = $props()

  const DARK_PAGES = { background: '#211f1c', foreground: '#e6e1d5' }

  const detail = new LiveQuery<PaperDetail | null>(
    () => window.whylight.library.get(props.paperId),
    ['papers', 'files', 'read_throughs'],
    null
  )
  const highlights = new LiveQuery<Highlight[]>(
    () => window.whylight.highlights.list(props.paperId),
    ['highlights'],
    []
  )
  const extras = new LiveQuery<Record<string, HighlightExtras>>(
    () => window.whylight.highlights.extras(props.paperId),
    ['highlight_tags', 'tags', 'links', 'highlights', 'papers'],
    {}
  )
  const links = liveLinks(() => props.paperId)
  /** A question shows its answer itself. */
  const listedLinks = $derived(links.value.filter(({ typeId }) => typeId !== ANSWERS_LINK_TYPE))
  const clips = liveClips(() => props.paperId)
  /** Read-throughs whose highlights are hidden for now. */
  let hiddenLayers = $state<string[]>([])
  const readThroughs = $derived(detail.value?.readThroughs ?? [])
  const currentReadThroughId = $derived(readThroughs.at(-1)?.id ?? null)
  const visible = $derived(
    highlights.value.filter(({ readThroughId }) => !hiddenLayers.includes(readThroughId))
  )
  const file = $derived(detail.value?.files.find(({ kind }) => kind === 'paper') ?? null)
  const pageColors = $derived(
    settings.theme === 'dark' && settings.value.darkPages ? DARK_PAGES : null
  )

  let viewer = $state.raw<DocumentViewer | null>(null)
  let page = $state(1)
  let zoom = $state(1)
  let outline = $state.raw<OutlineEntry[]>([])
  let showsOutline = $state(false)
  let showsPanel = $state(true)
  let isFocused = $state(false)
  let isFinding = $state(false)
  let findResult = $state<FindResult | null>(null)

  let tool = $state<'select' | 'area'>('select')
  let selectedId = $state<string | null>(null)
  /** Text or area waiting for a kind. */
  let pending = $state.raw<{ placement: HighlightPlacement; at: Point } | null>(null)
  /** The highlight being edited beside the text. */
  let editing = $state<{ id: string; at: Point } | null>(null)
  /** The highlight whose range the next selection replaces. */
  let movingId = $state<string | null>(null)

  const edited = $derived(highlights.value.find(({ id }) => id === editing?.id))

  const styleOf = $derived.by(() => {
    const selected = selectedId
    const current = currentReadThroughId
    return (highlight: Highlight): HighlightStyle => ({
      color: highlight.color ?? kinds.byId(highlight.kindId).color,
      isFaded: highlight.readThroughId !== current,
      isSelected: highlight.id === selected
    })
  })

  async function onready(ready: DocumentViewer): Promise<void> {
    viewer = ready
    outline = await ready.outline()
  }

  // Opens at a highlight when the route names one, once both the PDF and the list are here.
  let hasRevealed = false
  $effect(() => {
    const target = highlights.value.find(({ id }) => id === props.highlightId)
    if (hasRevealed || !viewer || !target) return
    hasRevealed = true
    select(target)
  })

  function select(highlight: Highlight): void {
    selectedId = highlight.id
    if (highlight.anchorState === 'orphan') return
    viewer?.reveal(highlight.page, highlight.anchors[0]?.rects[0])
  }

  function selectNeighbour(step: 1 | -1): void {
    const list = visible.filter(({ anchorState }) => anchorState !== 'orphan')
    if (list.length === 0) return
    const current = list.findIndex(({ id }) => id === selectedId)
    const next = current < 0 ? (step > 0 ? 0 : list.length - 1) : current + step
    if (list[next]) select(list[next])
  }

  async function onplacement(placement: HighlightPlacement | null, at: Point): Promise<void> {
    if (!placement) {
      pending = null
      editing = null
      selectedId = null
      return
    }
    if (movingId) {
      const moved = await run('highlight.place', { id: movingId, ...placement })
      movingId = null
      clearSelection()
      if (moved) selectedId = moved.id
      return
    }
    pending = { placement, at }
    editing = null
  }

  async function pickKind(kindId: string): Promise<void> {
    if (pending && file) {
      const { placement, at } = pending
      const type = tool === 'area' ? 'area' : 'text'
      clearSelection()
      const created = await run('highlight.create', { fileId: file.id, kindId, type, ...placement })
      if (!created) return
      selectedId = created.id
      editing = { id: created.id, at }
    } else if (selectedId) {
      await run('highlight.update', { id: selectedId, patch: { kindId } })
    }
  }

  function clearSelection(): void {
    pending = null
    tool = 'select'
    window.getSelection()?.removeAllRanges()
  }

  async function remove(id: string): Promise<void> {
    editing = null
    if (selectedId === id) selectedId = null
    await run('highlight.remove', { ids: [id] })
    toasts.show('Highlight deleted', undoAction)
  }

  function startMoving(id: string): void {
    movingId = id
    tool = highlights.value.find((item) => item.id === id)?.type === 'area' ? 'area' : 'select'
    toasts.show('Select the new range in the paper. Esc cancels.')
  }

  function closeFind(): void {
    isFinding = false
    viewer?.closeSearch()
  }

  /** Esc closes one thing at a time, the most temporary first. */
  function escape(): void {
    if (editing) editing = null
    else if (pending || movingId || tool === 'area') {
      movingId = null
      clearSelection()
    } else if (isFinding) closeFind()
    else if (isFocused) isFocused = false
    else selectedId = null
  }

  const group = 'Reader'
  const commands: Shortcut[] = [
    { keys: 'Ctrl+F', label: 'Find in paper', group, run: () => (isFinding = true) },
    { keys: 'Ctrl+=', label: 'Zoom in', group, run: () => viewer?.zoomIn() },
    { keys: 'Ctrl++', label: 'Zoom in', group, run: () => viewer?.zoomIn() },
    { keys: 'Ctrl+-', label: 'Zoom out', group, run: () => viewer?.zoomOut() },
    { keys: 'Ctrl+0', label: 'Fit width', group, run: () => viewer?.fitWidth() },
    { keys: 'F', label: 'Focus mode', group, run: () => (isFocused = !isFocused) },
    { keys: 'O', label: 'Contents', group, run: () => (showsOutline = !showsOutline) },
    { keys: 'H', label: 'Highlights panel', group, run: () => (showsPanel = !showsPanel) },
    { keys: 'A', label: 'Highlight an area', group, run: toggleArea },
    { keys: 'J', label: 'Next highlight', group, run: () => selectNeighbour(1) },
    { keys: 'K', label: 'Previous highlight', group, run: () => selectNeighbour(-1) },
    {
      keys: 'Delete',
      label: 'Delete highlight',
      group,
      run: () => selectedId && void remove(selectedId)
    },
    { keys: 'Esc', label: 'Cancel or close', group, run: escape }
  ]
  $effect(() => shortcuts.register(commands))
  $effect(() =>
    shortcuts.register(
      kinds.active.flatMap(({ id, name, shortcut }) =>
        shortcut
          ? [{ keys: shortcut, label: name, group: 'Highlight as', run: () => void pickKind(id) }]
          : []
      )
    )
  )

  function toggleLayer(id: string): void {
    hiddenLayers = hiddenLayers.includes(id)
      ? hiddenLayers.filter((other) => other !== id)
      : [...hiddenLayers, id]
  }

  let tracker: SittingTracker | null = null
  $effect(() => {
    const readThroughId = currentReadThroughId
    if (!readThroughId) return
    const created = new SittingTracker({
      paperId: props.paperId,
      readThroughId,
      save: (sitting) => void window.whylight.reading.saveSitting(sitting)
    })
    created.activity(untrack(() => page))
    tracker = created
    return () => {
      tracker = null
      created.finish()
    }
  })
  const noteActivity = (): void => tracker?.activity(page)

  function toggleArea(): void {
    tool = tool === 'area' ? 'select' : 'area'
    pending = null
  }
</script>

<svelte:window onpointermove={noteActivity} onkeydown={noteActivity} onwheel={noteActivity} />
<div class="reader" class:dark-pages={pageColors !== null}>
  {#if !isFocused}
    <ReaderToolbar
      title={detail.value?.title ?? ''}
      onshowpaper={() => navigation.go({ name: 'paper', paperId: props.paperId })}
      {viewer}
      {page}
      {zoom}
      {showsOutline}
      {showsPanel}
      isDrawingArea={tool === 'area'}
      onfind={() => (isFinding = true)}
      onfocus={() => (isFocused = true)}
      ontoggleoutline={() => (showsOutline = !showsOutline)}
      ontogglepanel={() => (showsPanel = !showsPanel)}
      ontogglearea={toggleArea}
    />
  {/if}

  <div class="body">
    {#if showsOutline && !isFocused}
      <nav class="outline" aria-label="Contents">
        {#if outline.length > 0}
          <OutlineList
            entries={outline}
            ongo={(destination) => viewer?.goToDestination(destination)}
          />
        {:else}
          <p class="muted">This PDF has no table of contents.</p>
        {/if}
      </nav>
    {/if}

    <div class="paper">
      {#if isFinding}
        <FindBar
          result={findResult}
          onsearch={(query, options) => viewer?.search(query, options)}
          onclose={closeFind}
        />
      {/if}
      {#if file && !file.isMissing}
        {#key `${file.id} ${pageColors !== null}`}
          <PdfPane
            fileId={file.id}
            highlights={visible}
            {styleOf}
            passage={props.passage}
            {tool}
            {pageColors}
            {onready}
            onplacement={(placement, at) => void onplacement(placement, at)}
            onhighlightclick={({ id }, at) => {
              selectedId = id
              editing = { id, at }
            }}
            onpage={(value) => (page = value)}
            onzoom={(value) => (zoom = value)}
            onfound={(value) => (findResult = value)}
          />
        {/key}
      {:else if detail.loaded}
        <EmptyState title="PDF needed">
          <p>
            Your highlights are safe. Drop any copy of this paper here to attach them to it again.
          </p>
          <button class="button primary" onclick={() => void importer.attachChosen(props.paperId)}>
            Choose the PDF
          </button>
        </EmptyState>
      {/if}
    </div>

    {#if showsPanel && !isFocused}
      <HighlightPanel
        highlights={visible}
        extras={extras.value}
        links={listedLinks}
        clips={clips.value}
        {currentReadThroughId}
        {selectedId}
        onselect={select}
        onmove={({ id }) => startMoving(id)}
        ondelete={({ id }) => void remove(id)}
      >
        {#snippet header()}
          <LayerBar
            paperId={props.paperId}
            {readThroughs}
            hidden={hiddenLayers}
            ontoggle={toggleLayer}
          />
        {/snippet}
      </HighlightPanel>
    {/if}
  </div>
</div>

{#if pending}
  <Popover x={pending.at.x} y={pending.at.y} label="New highlight">
    <div class="picker"><KindPicker onpick={(kindId) => void pickKind(kindId)} /></div>
  </Popover>
{:else if editing && edited}
  <Popover x={editing.at.x} y={editing.at.y} label="Edit highlight">
    {#key edited.id}
      <HighlightEditor
        highlight={edited}
        onclose={() => (editing = null)}
        ondelete={() => void remove(edited.id)}
      />
    {/key}
  </Popover>
{/if}

<style>
  .reader {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .reader.dark-pages {
    --highlight-blend: normal;
    --highlight-strength: 32%;
  }
  .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  .paper {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .outline {
    width: 260px;
    padding: 12px 10px 12px 0;
    overflow-y: auto;
    background: var(--surface-sunken);
    border-right: 1px solid var(--border);
  }
  .outline p {
    padding: 12px 20px;
  }
  .picker {
    padding: 8px;
  }
</style>
