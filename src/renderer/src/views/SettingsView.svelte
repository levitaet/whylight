<script lang="ts">
  import type { AppInfo } from '../../../shared/api'
  import BackupSettings from '../settings/BackupSettings.svelte'
  import MetadataSettings from '../settings/MetadataSettings.svelte'
  import FieldSettings from '../settings/FieldSettings.svelte'
  import FolderField from '../settings/FolderField.svelte'
  import KindSettings from '../settings/KindSettings.svelte'
  import LinkTypeSettings from '../settings/LinkTypeSettings.svelte'
  import PluginSettings from '../settings/PluginSettings.svelte'
  import ZoteroImport from '../settings/ZoteroImport.svelte'
  import TagSettings from '../settings/TagSettings.svelte'
  import type { Theme } from '../../../shared/settings'
  import { help } from '../stores/help.svelte'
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

<div class="view">
  <header class="view-header">
    <h1>Settings</h1>
    <button class="button" onclick={() => (help.isOpen = true)}>Keyboard shortcuts</button>
  </header>
  <section>
    <h2>Appearance</h2>
    <label class="field">
      <span>Theme</span>
      <select
        value={settings.value.theme}
        onchange={(event) => settings.update({ theme: event.currentTarget.value as Theme })}
      >
        {#each themes as { value, label } (value)}<option {value}>{label}</option>{/each}
      </select>
    </label>
    <label class="check">
      <input
        type="checkbox"
        checked={settings.value.darkPages}
        onchange={(event) => settings.update({ darkPages: event.currentTarget.checked })}
      />
      Darken PDF pages in the dark theme
    </label>
  </section>

  <section>
    <h2>Library folder</h2>
    <p class="muted">
      Your copies of the PDFs live here. Changing it doesn't move files: copy the old folder's
      content yourself first.
    </p>
    <FolderField
      label="PDF folder"
      setting="libraryFolder"
      fallback={info?.libraryFolder}
      question="Where should PDFs live?"
    />
  </section>

  <section>
    <h2>Zotero</h2>
    <p class="muted">
      Brings over papers, collections, tags, notes and highlights. Zotero stays as it is.
    </p>
    <div><ZoteroImport /></div>
  </section>

  <PluginSettings />
  <KindSettings />
  <FieldSettings />
  <LinkTypeSettings />
  <TagSettings />
  <MetadataSettings />

  <BackupSettings {info} />

  {#if info}<p class="muted">Whylight {info.version} · Database in {info.dataFolder}</p>{/if}
</div>

<style>
  .view {
    display: flex;
    flex-direction: column;
    gap: 32px;
  }
  .view-header {
    margin-bottom: 0;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .field {
    display: grid;
    grid-template-columns: 130px auto auto;
    align-items: center;
    justify-content: start;
    gap: 12px;
  }
  .check {
    display: flex;
    gap: 8px;
  }
</style>
