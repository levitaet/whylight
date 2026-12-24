<script lang="ts">
  import type { AppInfo } from '../../../shared/api'
  import type { Theme } from '../../../shared/settings'
  import { settings } from '../stores/settings.svelte'

  const themes: { value: Theme; label: string }[] = [
    { value: 'system', label: 'Match Windows' },
    { value: 'light', label: 'Light' },
    { value: 'sepia', label: 'Sepia' },
    { value: 'dark', label: 'Dark' }
  ]

  let info = $state<AppInfo>()
  void window.whylight.app.info().then((value) => (info = value))
</script>

<div class="page">
  <header class="page-header"><h1>Settings</h1></header>
  <label>
    Theme
    <select
      value={settings.value.theme}
      onchange={(event) => settings.update({ theme: event.currentTarget.value as Theme })}
    >
      {#each themes as { value, label } (value)}<option {value}>{label}</option>{/each}
    </select>
  </label>
  {#if info}
    <p class="muted">Whylight {info.version} · Library folder: {info.libraryFolder}</p>
  {/if}
</div>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
  }
</style>
