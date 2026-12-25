<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import Focus from '@lucide/svelte/icons/maximize'
  import List from '@lucide/svelte/icons/list'
  import MoveHorizontal from '@lucide/svelte/icons/move-horizontal'
  import PanelRight from '@lucide/svelte/icons/panel-right'
  import Search from '@lucide/svelte/icons/search'
  import SquareDashed from '@lucide/svelte/icons/square-dashed'
  import ZoomIn from '@lucide/svelte/icons/zoom-in'
  import ZoomOut from '@lucide/svelte/icons/zoom-out'
  import IconButton from '../components/IconButton.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import type { DocumentViewer } from './document-viewer'

  interface Props {
    title: string
    onshowpaper: () => void
    viewer: DocumentViewer | null
    page: number
    zoom: number
    showsOutline: boolean
    showsPanel: boolean
    isDrawingArea: boolean
    onfind: () => void
    onfocus: () => void
    ontoggleoutline: () => void
    ontogglepanel: () => void
    ontogglearea: () => void
  }
  const {
    title,
    onshowpaper,
    viewer,
    page,
    zoom,
    showsOutline,
    showsPanel,
    isDrawingArea,
    onfind,
    onfocus,
    ontoggleoutline,
    ontogglepanel,
    ontogglearea
  }: Props = $props()

  function goToTypedPage(event: Event & { currentTarget: HTMLInputElement }): void {
    viewer?.goToPage(Number(event.currentTarget.value))
    event.currentTarget.value = String(page)
  }
</script>

<header>
  <IconButton
    icon={ArrowLeft}
    label="Back"
    keys="Alt+Left"
    onclick={() => (navigation.canGoBack ? navigation.back() : navigation.go({ name: 'library' }))}
  />
  <IconButton
    icon={List}
    label="Contents"
    keys="O"
    pressed={showsOutline}
    onclick={ontoggleoutline}
  />
  <h1><button title="{title} (paper details)" onclick={onshowpaper}>{title}</button></h1>

  {#if viewer}
    <label class="pages">
      <span class="visually-hidden">Page</span>
      <input type="text" inputmode="numeric" value={page} onchange={goToTypedPage} />
      <span class="muted">/ {viewer.pageCount}</span>
    </label>
  {/if}
  <IconButton icon={ZoomOut} label="Zoom out" keys="Ctrl+-" onclick={() => viewer?.zoomOut()} />
  <span class="zoom muted">{Math.round(zoom * 100)}%</span>
  <IconButton icon={ZoomIn} label="Zoom in" keys="Ctrl+=" onclick={() => viewer?.zoomIn()} />
  <IconButton
    icon={MoveHorizontal}
    label="Fit width"
    keys="Ctrl+0"
    onclick={() => viewer?.fitWidth()}
  />
  <span class="divider"></span>
  <IconButton
    icon={SquareDashed}
    label="Highlight an area"
    keys="A"
    pressed={isDrawingArea}
    onclick={ontogglearea}
  />
  <IconButton icon={Search} label="Find" keys="Ctrl+F" onclick={onfind} />
  <IconButton icon={Focus} label="Focus mode" keys="F" onclick={onfocus} />
  <IconButton
    icon={PanelRight}
    label="Highlights"
    keys="H"
    pressed={showsPanel}
    onclick={ontogglepanel}
  />
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 6px 10px;
    background: var(--bg);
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
  h1 button:hover {
    color: var(--accent);
  }
  .pages {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-right: 8px;
  }
  .pages input {
    width: 46px;
    text-align: right;
  }
  .zoom {
    width: 42px;
    text-align: center;
    font-size: 12px;
  }
  .divider {
    width: 1px;
    height: 20px;
    margin: 0 8px;
    background: var(--border-strong);
  }
</style>
