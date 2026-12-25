<script module lang="ts">
  export interface Point {
    x: number
    y: number
  }
</script>

<script lang="ts" generics="M extends Mark">
  import { onMount } from 'svelte'
  import type { HighlightPlacement } from '../../../shared/commands'
  import { measureRange } from '../../../shared/page-text'
  import type { Passage } from '../../../shared/search'
  import type { ReadingPosition } from '../../../shared/views'
  import { toasts } from '../stores/toasts.svelte'
  import {
    DocumentViewer,
    type FindResult,
    type PageColors,
    type RenderedPage
  } from './document-viewer'
  import {
    drawHighlights,
    drawPassage,
    highlightAt,
    type HighlightStyle,
    type Mark
  } from './highlight-layer'
  import type { Box } from './line-boxes'
  import { placementOfArea, placementOfSelection } from './selection'

  interface Props {
    fileId: string
    highlights: M[]
    styleOf: (highlight: M) => HighlightStyle
    tool: 'select' | 'area'
    passage?: Passage
    pageColors: PageColors | null
    onready: (viewer: DocumentViewer) => void
    /** The user finished selecting text or drawing an area. Null when a click cleared it. */
    onplacement: (placement: HighlightPlacement | null, at: Point) => void
    onhighlightclick: (highlight: M, at: Point) => void
    onpage?: (page: number) => void
    onzoom?: (scale: number) => void
    onfound?: (result: FindResult) => void
  }
  const props: Props = $props()

  const SAVE_POSITION_AFTER_MS = 500

  let container: HTMLDivElement
  let viewer: DocumentViewer | null = null
  let failure = $state<string | null>(null)
  let areaStart: Point | null = null
  let areaBox = $state<Box | null>(null)
  let hasShownPassage = false
  let saveTimer: ReturnType<typeof setTimeout> | undefined

  onMount(() => {
    // The file and colours are fixed for a pane: the reader makes a new one when they change.
    const { fileId, pageColors } = props
    let latestPosition: ReadingPosition | null = null
    const savePosition = (): void => {
      if (latestPosition) void window.whylight.reading.savePosition(fileId, latestPosition)
      latestPosition = null
    }

    async function open(): Promise<void> {
      const created = await DocumentViewer.create({
        container,
        pageColors,
        events: {
          pageRendered: (page) => draw(page),
          pageChanged: (page) => props.onpage?.(page),
          zoomChanged: (scale) => props.onzoom?.(scale),
          found: (result) => props.onfound?.(result),
          positionChanged(position) {
            latestPosition = position
            clearTimeout(saveTimer)
            saveTimer = setTimeout(savePosition, SAVE_POSITION_AFTER_MS)
          }
        }
      })
      const [data, position] = await Promise.all([
        window.whylight.library.readPdf(fileId),
        window.whylight.reading.position(fileId)
      ])
      viewer = created
      await created.open(data, position)
      if (props.passage && !hasShownPassage) created.goToPage(props.passage.page)
      props.onready(created)
    }

    open().catch((error) => (failure = error instanceof Error ? error.message : String(error)))
    return () => {
      clearTimeout(saveTimer)
      savePosition()
      viewer?.destroy()
    }
  })

  function draw(page: RenderedPage): void {
    drawHighlights(page, props.highlights, props.styleOf)
    const { passage } = props
    if (passage?.page !== page.number) return
    const rects = measureRange(page.items, passage.start, passage.end)
    drawPassage(page, rects)
    if (!hasShownPassage) viewer?.reveal(page.number, rects[0])
    hasShownPassage = true
  }

  $effect(() => {
    // Read both, so any change to a highlight or its style redraws.
    void props.highlights
    void props.styleOf
    viewer?.renderedPages().forEach(draw)
  })

  function pageUnder(target: EventTarget | null): RenderedPage | null {
    const element = target instanceof Element ? target.closest('.page') : null
    return viewer?.renderedPages().find((page) => page.element === element) ?? null
  }

  function onpointerdown(event: PointerEvent): void {
    if (props.tool !== 'area' || event.button !== 0) return
    event.preventDefault()
    container.setPointerCapture(event.pointerId)
    areaStart = { x: event.clientX, y: event.clientY }
  }

  function onpointermove(event: PointerEvent): void {
    if (!areaStart) return
    areaBox = {
      left: Math.min(areaStart.x, event.clientX),
      top: Math.min(areaStart.y, event.clientY),
      right: Math.max(areaStart.x, event.clientX),
      bottom: Math.max(areaStart.y, event.clientY)
    }
  }

  function onpointerup(event: PointerEvent): void {
    const at = { x: event.clientX, y: event.clientY }
    if (areaStart) {
      finishArea(at)
      return
    }
    // The browser updates the selection after this event.
    const { target } = event
    setTimeout(() => finishSelection(target, at))
  }

  function finishArea(at: Point): void {
    const box = areaBox
    const page = areaStart && pageUnder(document.elementFromPoint(areaStart.x, areaStart.y))
    areaStart = null
    areaBox = null
    const isBigEnough = box && box.right - box.left > 8 && box.bottom - box.top > 8
    if (!isBigEnough) return
    if (!page) {
      toasts.show('Start the box on a page')
      return
    }
    props.onplacement(placementOfArea(page, box), at)
  }

  function finishSelection(target: EventTarget | null, at: Point): void {
    const selection = window.getSelection()
    const placement = selection && placementOfSelection(selection, viewer?.renderedPages() ?? [])
    props.onplacement(placement, at)
    if (placement) return
    const page = pageUnder(target)
    const highlight = page && highlightAt(page, props.highlights, at.x, at.y)
    if (highlight) props.onhighlightclick(highlight, at)
  }
</script>

<div class="pane">
  {#if failure}
    <p class="failure" role="alert">This PDF could not be opened. {failure}</p>
  {/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    bind:this={container}
    class="container"
    class:drawing={props.tool === 'area'}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
  >
    <div class="pdfViewer"></div>
  </div>
</div>
{#if areaBox}
  <div
    class="area"
    style:left="{areaBox.left}px"
    style:top="{areaBox.top}px"
    style:width="{areaBox.right - areaBox.left}px"
    style:height="{areaBox.bottom - areaBox.top}px"
  ></div>
{/if}

<style>
  .pane {
    position: relative;
    flex: 1;
    min-width: 0;
    background: var(--desk);
  }
  .container {
    position: absolute;
    inset: 0;
    overflow: auto;
    padding-top: 12px;
  }
  .container.drawing {
    cursor: crosshair;
    user-select: none;
  }
  .container.drawing :global(.textLayer) {
    pointer-events: none;
  }
  .failure {
    padding: 40px;
    text-align: center;
    color: var(--danger);
  }
  .container :global(.page) {
    box-shadow: 0 1px 6px rgb(0 0 0 / 0.18);
  }
  .container :global(.canvasWrapper) {
    filter: var(--page-filter);
  }
  .container :global(.mark-layer) {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .container :global(.highlight-layer) {
    mix-blend-mode: var(--highlight-blend);
  }
  .container :global(.mark) {
    position: absolute;
    border-radius: 2px;
    background: color-mix(in srgb, var(--color) var(--highlight-strength, 60%), transparent);
  }
  .container :global(.mark.passage) {
    background: none;
    border-bottom: 3px solid var(--accent);
  }
  .container :global(.mark.area) {
    background: color-mix(in srgb, var(--color) 18%, transparent);
    border: 2px solid var(--color);
  }
  .container :global(.mark.faded) {
    opacity: 0.4;
  }
  .container :global(.mark.text.selected) {
    background: var(--color);
    box-shadow: 0 0 0 2px var(--color);
  }
  .container :global(.mark.area.selected) {
    background: color-mix(in srgb, var(--color) 35%, transparent);
  }
  .area {
    position: fixed;
    border: 2px dashed var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    pointer-events: none;
    z-index: 20;
  }
</style>
