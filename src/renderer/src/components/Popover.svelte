<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    x: number
    y: number
    label: string
    children: Snippet
  }
  const { x, y, label, children }: Props = $props()

  const MARGIN = 10
  let width = $state(0)
  let height = $state(0)
  let windowWidth = $state(window.innerWidth)
  let windowHeight = $state(window.innerHeight)

  const left = $derived(Math.max(MARGIN, Math.min(x - width / 2, windowWidth - width - MARGIN)))
  // Below the pointer, or above it when there's no room.
  const top = $derived(
    y + MARGIN + height > windowHeight - MARGIN ? Math.max(MARGIN, y - height - MARGIN) : y + MARGIN
  )
</script>

<svelte:window bind:innerWidth={windowWidth} bind:innerHeight={windowHeight} />
<div
  class="popover"
  role="dialog"
  aria-label={label}
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  style:left="{left}px"
  style:top="{top}px"
>
  {@render children()}
</div>

<style>
  .popover {
    position: fixed;
    z-index: 30;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
</style>
