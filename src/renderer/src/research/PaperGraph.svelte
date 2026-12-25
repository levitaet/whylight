<script lang="ts">
  import type { PaperGraph } from '../../../shared/research'
  import { plural } from '../../../shared/text'
  import { navigation } from '../stores/navigation.svelte'
  import { drawEdges, layoutGraph } from './graph-layout'

  const { graph }: { graph: PaperGraph } = $props()

  const WIDTH = 820
  const MAX_TITLE = 30

  const linkedIds = $derived(new Set(graph.edges.flatMap(({ from, to }) => [from, to])))
  const nodes = $derived(graph.nodes.filter(({ id }) => linkedIds.has(id)))
  const unlinkedCount = $derived(graph.nodes.length - nodes.length)
  const height = $derived(Math.min(560, 220 + nodes.length * 28))
  const positions = $derived(
    layoutGraph(
      nodes.map(({ id }) => id),
      graph.edges,
      { width: WIDTH - 120, height: height - 20 }
    )
  )
  const edges = $derived(drawEdges(graph.edges, positions))
  /** The paper under the pointer, whose links stand out. */
  let focusedId = $state<string | null>(null)
  const isDimmed = (...ids: string[]): boolean => focusedId !== null && !ids.includes(focusedId)

  const open = (paperId: string): void => navigation.go({ name: 'paper', paperId })
  const shorten = (title: string): string =>
    title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE).trimEnd()}…` : title
</script>

<svg viewBox="-60 0 {WIDTH} {height}" role="group" aria-label="How the papers are linked">
  <defs>
    <marker
      id="arrow"
      viewBox="0 0 8 8"
      refX="7"
      refY="4"
      markerWidth="7"
      markerHeight="7"
      orient="auto"
    >
      <path d="M 0 0 L 8 4 L 0 8 z" />
    </marker>
  </defs>
  {#each edges as { key, from, to, label, path, middle } (key)}
    <g class="edge" class:dimmed={isDimmed(from, to)}>
      <path d={path} marker-end="url(#arrow)" />
      <text x={middle.x} y={middle.y} dy="4">{label}</text>
    </g>
  {/each}
  {#each nodes as { id, title } (id)}
    {@const { x, y } = positions.get(id)!}
    <g
      class="node"
      role="link"
      tabindex="0"
      aria-label={title}
      transform="translate({x} {y})"
      onclick={() => open(id)}
      onkeydown={(event) => event.key === 'Enter' && open(id)}
      onpointerenter={() => (focusedId = id)}
      onpointerleave={() => (focusedId = null)}
      onfocus={() => (focusedId = id)}
      onblur={() => (focusedId = null)}
    >
      <title>{title}</title>
      <circle r="7" />
      <text y="22">{shorten(title)}</text>
    </g>
  {/each}
</svg>
{#if unlinkedCount > 0}
  <p class="muted">{plural(unlinkedCount, 'paper')} without links to others here.</p>
{/if}

<style>
  svg {
    width: 100%;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  text {
    fill: var(--text);
    stroke: var(--surface);
    stroke-width: 4px;
    paint-order: stroke;
    font-size: 12px;
    text-anchor: middle;
  }
  .edge path {
    fill: none;
    stroke: var(--text-faint);
    stroke-width: 1.4px;
  }
  .edge text {
    fill: var(--text-muted);
    font-size: 11px;
  }
  marker path {
    fill: var(--text-faint);
  }
  .edge {
    transition: opacity 120ms;
  }
  .dimmed {
    opacity: 0.25;
  }
  .node {
    cursor: pointer;
  }
  .node text {
    font-weight: 500;
  }
  circle {
    fill: var(--accent);
    stroke: var(--surface);
    stroke-width: 2px;
  }
  .node:focus-visible {
    outline: none;
  }
  .node:hover circle,
  .node:focus-visible circle {
    stroke: var(--text);
  }
</style>
