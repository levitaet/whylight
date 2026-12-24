<script lang="ts">
  import EmptyState from './components/EmptyState.svelte'
  import Sidebar from './components/Sidebar.svelte'
  import Toasts from './components/Toasts.svelte'
  import { history } from './stores/history.svelte'
  import { navigation } from './stores/navigation.svelte'
  import { settings } from './stores/settings.svelte'
  import { shortcuts } from './stores/shortcuts.svelte'
  import SettingsView from './views/SettingsView.svelte'

  void history.connect()
  void settings.connect()

  $effect(() => {
    document.documentElement.dataset.theme = settings.theme
  })

  $effect(() =>
    shortcuts.register([
      { keys: 'Ctrl+Z', label: 'Undo', group: 'Everywhere', run: () => void history.undo() },
      { keys: 'Ctrl+Y', label: 'Redo', group: 'Everywhere', run: () => void history.redo() },
      { keys: 'Ctrl+Shift+Z', label: 'Redo', group: 'Everywhere', run: () => void history.redo() },
      { keys: 'Alt+Left', label: 'Back', group: 'Everywhere', run: () => navigation.back() },
      { keys: 'Alt+Right', label: 'Forward', group: 'Everywhere', run: () => navigation.forward() }
    ])
  )
</script>

<svelte:window onkeydown={(event) => shortcuts.handle(event)} />

<div class="app">
  <Sidebar />
  <main>
    {#if navigation.route.name === 'settings'}
      <SettingsView />
    {:else}
      <EmptyState title="Nothing here yet" />
    {/if}
  </main>
</div>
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
</style>
