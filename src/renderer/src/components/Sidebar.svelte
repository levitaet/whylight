<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import FolderKanban from '@lucide/svelte/icons/folder-kanban'
  import Loader from '@lucide/svelte/icons/loader'
  import Library from '@lucide/svelte/icons/library'
  import Redo from '@lucide/svelte/icons/redo-2'
  import Search from '@lucide/svelte/icons/search'
  import Settings from '@lucide/svelte/icons/settings'
  import Table from '@lucide/svelte/icons/table-2'
  import Trash from '@lucide/svelte/icons/trash-2'
  import Undo from '@lucide/svelte/icons/undo-2'
  import type { Component } from 'svelte'
  import CollectionTree from '../organize/CollectionTree.svelte'
  import JobsPanel from './JobsPanel.svelte'
  import { history } from '../stores/history.svelte'
  import { jobs } from '../stores/jobs.svelte'
  import { navigation, type Route, type RouteName } from '../stores/navigation.svelte'

  let showsJobs = $state(false)

  interface Item {
    route: Route
    label: string
    icon: Component
  }

  const PARENTS: Partial<Record<RouteName, RouteName>> = {
    project: 'projects',
    comparison: 'comparisons'
  }

  /** A project counts as Projects, but a collection has its own entry. */
  function isCurrent({ name }: Route): boolean {
    const { route } = navigation
    if (route.name === 'library') return name === 'library' && !route.collectionId
    return route.name === name || PARENTS[route.name] === name
  }

  const items: Item[] = [
    { route: { name: 'library' }, label: 'Library', icon: Library },
    { route: { name: 'search' }, label: 'Search', icon: Search },
    { route: { name: 'projects' }, label: 'Projects', icon: FolderKanban },
    { route: { name: 'comparisons' }, label: 'Compare', icon: Table }
  ]
  const utilities: Item[] = [
    { route: { name: 'trash' }, label: 'Trash', icon: Trash },
    { route: { name: 'settings' }, label: 'Settings', icon: Settings }
  ]
</script>

{#snippet link({ route, label, icon: Icon }: Item)}
  <button
    class="item"
    aria-current={isCurrent(route) ? 'page' : undefined}
    onclick={() => navigation.go(route)}
  >
    <Icon size={17} />
    {label}
  </button>
{/snippet}

<nav aria-label="Main">
  <div class="tools">
    <button
      title="Back (Alt+Left)"
      aria-label="Back"
      disabled={!navigation.canGoBack}
      onclick={() => navigation.back()}><ArrowLeft size={16} /></button
    >
    <button
      title="Forward (Alt+Right)"
      aria-label="Forward"
      disabled={!navigation.canGoForward}
      onclick={() => navigation.forward()}><ArrowRight size={16} /></button
    >
    <span class="gap"></span>
    <button
      title={history.state.undo ? `Undo: ${history.state.undo} (Ctrl+Z)` : 'Nothing to undo'}
      aria-label="Undo"
      disabled={!history.state.undo}
      onclick={() => history.undo()}><Undo size={16} /></button
    >
    <button
      title={history.state.redo ? `Redo: ${history.state.redo} (Ctrl+Y)` : 'Nothing to redo'}
      aria-label="Redo"
      disabled={!history.state.redo}
      onclick={() => history.redo()}><Redo size={16} /></button
    >
  </div>

  {#each items as item (item.label)}{@render link(item)}{/each}
  <CollectionTree />
  <span class="spacer"></span>
  {#if jobs.summary}
    <button class="item" onclick={() => (showsJobs = true)}>
      <Loader size={17} />
      {jobs.summary}
    </button>
  {/if}
  {#each utilities as item (item.label)}{@render link(item)}{/each}
</nav>
{#if showsJobs}<JobsPanel onclose={() => (showsJobs = false)} />{/if}

<style>
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 208px;
    padding: 12px 10px;
    background: var(--surface-sunken);
    border-right: 1px solid var(--border);
  }
  .tools {
    display: flex;
    margin-bottom: 12px;
  }
  .gap,
  .spacer {
    flex: 1;
  }
  .tools button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    cursor: pointer;
  }
  .tools button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    text-align: left;
  }
  .item:hover,
  .tools button:hover:not(:disabled) {
    background: var(--surface-hover);
  }
  .item[aria-current] {
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
  }
</style>
