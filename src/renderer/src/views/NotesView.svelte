<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import SquareDashed from '@lucide/svelte/icons/square-dashed'
  import ZoomIn from '@lucide/svelte/icons/zoom-in'
  import ZoomOut from '@lucide/svelte/icons/zoom-out'
  import type { HighlightPlacement } from '../../../shared/commands'
  import type { LibraryFile, PdfRect } from '../../../shared/entities'
  import { textWithin } from '../../../shared/page-text'
  import type { ClipView } from '../../../shared/research'
  import type { Passage } from '../../../shared/search'
  import type { PaperDetail } from '../../../shared/views'
  import HighlightPicker from '../components/HighlightPicker.svelte'
  import IconButton from '../components/IconButton.svelte'
  import Popover from '../components/Popover.svelte'
  import type { DocumentViewer } from '../reader/document-viewer'
  import type { HighlightStyle, Mark } from '../reader/highlight-layer'
  import PdfPane, { type Point } from '../reader/PdfPane.svelte'
  import ClipCard from '../research/ClipCard.svelte'
  import { liveClips } from '../research/queries'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { shortcuts } from '../stores/shortcuts.svelte'

  interface Props {
    fileId: string
    clipId?: string
    passage?: Passage
  }
  const { fileId, clipId, passage }: Props = $props()

  const query = new LiveQuery<LibraryFile | null>(
    () => window.whylight.library.file(fileId),
    ['files'],
    null
  )
  const file = $derived(query.value)
  const paperId = $derived(file?.paperId ?? null)

  const paper = new LiveQuery<PaperDetail | null>(
    async () => (paperId ? window.whylight.library.get(paperId) : null),
    ['papers'],
    null
  )
  const clips = liveClips(() => paperId ?? '')
  const own = $derived(clips.value.filter((clip) => clip.fileId === fileId))

  let viewer = $state.raw<DocumentViewer | null>(null)
  let isCutting = $state(false)
  // svelte-ignore state_referenced_locally
  let selectedId = $state<string | null>(clipId ?? null)
  /** The box that was just drawn, waiting for a place. */
  let pending = $state.raw<{ page: number; rect: PdfRect; text: string; at: Point } | null>(null)
  /** Choosing the highlight for a new clip, or for one that exists. */
  let choosingFor = $state<'new' | { clipId: string } | null>(null)

  const marks = $derived(
    own.map(({ id, page, rect }): Mark => ({
      id,
      type: 'area',
      anchorState: 'attached',
      anchors: [{ page, start: 0, end: 0, rects: [rect] }]
    }))
  )
  const styleOf = $derived.by(() => {
    const selected = selectedId
    return ({ id }: Mark): HighlightStyle => ({
      color: 'var(--accent)',
      isFaded: false,
      isSelected: id === selected
    })
  })

  let hasRevealed = false
  $effect(() => {
    const clip = own.find(({ id }) => id === clipId)
    if (hasRevealed || !viewer || !clip) return
    hasRevealed = true
    show(clip)
  })

  function show({ id, page, rect }: ClipView): void {
    selectedId = id
    viewer?.reveal(page, rect)
  }

  function onplacement(placement: HighlightPlacement | null, at: Point): void {
    const anchor = placement?.anchors[0]
    // Selecting text works as in any PDF, but only a box makes a clip.
    if (!anchor || !isCutting) {
      pending = null
      return
    }
    const { page, rects } = anchor
    const items = viewer?.renderedPages().find(({ number }) => number === page)?.items ?? []
    pending = { page, rect: rects[0], text: textWithin(items, rects[0]), at }
  }

  async function create(highlightId: string | null): Promise<void> {
    if (!pending) return
    const { page, rect, text } = pending
    pending = null
    isCutting = false
    const clip = await run('clip.create', {
      fileId,
      page,
      rect,
      transcription: text,
      highlightId
    })
    if (clip) selectedId = clip.id
  }

  function pickHighlight(highlightId: string): void {
    const target = choosingFor
    choosingFor = null
    if (target === 'new') void create(highlightId)
    else if (target) void run('clip.file', { id: target.clipId, highlightId, isFiled: true })
  }

  function showPaper(): void {
    if (paperId) navigation.go({ name: 'paper', paperId })
  }

  const toggleCutting = (): void => {
    isCutting = !isCutting
    pending = null
  }
  function escape(): void {
    if (pending) pending = null
    else if (isCutting) isCutting = false
    else selectedId = null
  }

  const group = 'Handwritten notes'
  $effect(() =>
    shortcuts.register([
      { keys: 'A', label: 'Cut out a piece', group, run: toggleCutting },
      { keys: 'Ctrl+=', label: 'Zoom in', group, run: () => viewer?.zoomIn() },
      { keys: 'Ctrl+-', label: 'Zoom out', group, run: () => viewer?.zoomOut() },
      { keys: 'Ctrl+0', label: 'Fit width', group, run: () => viewer?.fitWidth() },
      { keys: 'Esc', label: 'Cancel', group, run: escape }
    ])
  )

  const placesOf = ({ highlightIds, isInExtraNotes }: ClipView): string =>
    [
      highlightIds.length === 1 && 'On 1 highlight',
      highlightIds.length > 1 && `On ${highlightIds.length} highlights`,
      isInExtraNotes && 'In extra notes'
    ]
      .filter(Boolean)
      .join(' · ')
</script>

<div class="notes">
  <header>
    <IconButton
      icon={ArrowLeft}
      label="Back"
      keys="Alt+Left"
      onclick={() => (navigation.canGoBack ? navigation.back() : showPaper())}
    />
    <h1>
      <button onclick={showPaper}>
        {file?.originalName.replace(/\.pdf$/i, '')}
        {#if paper.value}<span class="muted">Notes on {paper.value.title}</span>{/if}
      </button>
    </h1>
    <IconButton icon={ZoomOut} label="Zoom out" keys="Ctrl+-" onclick={() => viewer?.zoomOut()} />
    <IconButton icon={ZoomIn} label="Zoom in" keys="Ctrl+=" onclick={() => viewer?.zoomIn()} />
    <button class="button" aria-pressed={isCutting} title="Cut out (A)" onclick={toggleCutting}>
      <SquareDashed size={16} />
      {isCutting ? 'Draw a box around it' : 'Cut out a piece'}
    </button>
  </header>

  <div class="body">
    <PdfPane
      {fileId}
      highlights={marks}
      {styleOf}
      {passage}
      tool={isCutting ? 'area' : 'select'}
      pageColors={null}
      onready={(ready) => (viewer = ready)}
      {onplacement}
      onhighlightclick={({ id }) => (selectedId = id)}
    />
    <aside aria-label="Pieces of these notes">
      {#if file && !file.hasText}
        <p class="muted">
          The handwriting in this PDF was not recognized, so search can't read it. Type what a piece
          says to make it findable.
        </p>
      {/if}
      {#each own as clip (clip.id)}
        <article class:selected={clip.id === selectedId}>
          <button class="where muted" onclick={() => show(clip)}>
            Page {clip.page}{placesOf(clip) ? ` · ${placesOf(clip)}` : ''}
          </button>
          <ClipCard {clip} maxWidth={290} />
          <button class="link-button" onclick={() => (choosingFor = { clipId: clip.id })}
            >Attach to a highlight</button
          >
        </article>
      {:else}
        {#if clips.loaded}
          <p class="muted empty">
            Press <kbd>A</kbd> and draw a box around a piece of your notes. It can go with a highlight
            or with the paper's extra notes.
          </p>
        {/if}
      {/each}
    </aside>
  </div>
</div>

{#if pending && choosingFor === null}
  <Popover x={pending.at.x} y={pending.at.y} label="New piece">
    <div class="new">
      {#if pending.text}<p>{pending.text}</p>{/if}
      <button class="button primary" onclick={() => (choosingFor = 'new')}
        >Attach to a highlight</button
      >
      <button class="button" onclick={() => void create(null)}>Add to extra notes</button>
    </div>
  </Popover>
{/if}
{#if choosingFor && paperId}
  <HighlightPicker
    title="Attach to a highlight"
    {paperId}
    onpick={pickHighlight}
    onclose={() => (choosingFor = null)}
  />
{/if}

<style>
  .notes {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 10px;
    border-bottom: 1px solid var(--border);
  }
  h1 {
    flex: 1;
    min-width: 0;
    margin: 0 10px;
    font-size: 15px;
  }
  h1 button {
    max-width: 100%;
    padding: 0;
    border: 0;
    background: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  h1 .muted {
    margin-left: 10px;
    font: 400 13px var(--font-ui);
  }
  header .button[aria-pressed='true'] {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }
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
  article {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 6px;
    padding: 10px 12px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    font-size: 13px;
  }
  article.selected {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .where {
    padding: 0;
    border: 0;
    background: none;
    font-size: 12px;
    cursor: pointer;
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
  .new {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 240px;
    padding: 10px;
  }
  .new p {
    color: var(--text-muted);
  }
  .new .button {
    justify-content: center;
  }
</style>
