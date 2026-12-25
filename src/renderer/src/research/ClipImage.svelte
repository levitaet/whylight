<script lang="ts">
  import type { Clip } from '../../../shared/entities'
  import { drawClip, useDocument } from '../reader/clip-images'

  /** Handwriting doesn't need more room than this to be read. */
  const { clip, maxWidth = 420 }: { clip: Clip; maxWidth?: number } = $props()

  const POINTS_TO_PIXELS = 4 / 3
  const width = $derived(
    Math.round(Math.min((clip.rect[2] - clip.rect[0]) * POINTS_TO_PIXELS, maxWidth))
  )
  let canvas: HTMLCanvasElement
  let hasFailed = $state(false)

  $effect(() => {
    const { page, rect, fileId } = clip
    const { document, release } = useDocument(fileId)
    let isCurrent = true
    document
      .then((pdf) => (isCurrent ? drawClip(canvas, pdf, { page, rect }, width) : undefined))
      .catch(() => (hasFailed = isCurrent))
    return () => {
      isCurrent = false
      release()
    }
  })
</script>

<canvas
  bind:this={canvas}
  class:hidden={hasFailed}
  style:width="{width}px"
  aria-label={clip.transcription || `Handwriting on page ${clip.page}`}
></canvas>
{#if hasFailed}<p class="muted">The PDF of these notes is missing.</p>{/if}

<style>
  canvas {
    display: block;
    max-width: 100%;
    height: auto;
    border-radius: var(--radius-small);
    background: #fff;
  }
  .hidden {
    display: none;
  }
</style>
