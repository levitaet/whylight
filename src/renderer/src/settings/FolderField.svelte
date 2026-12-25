<script lang="ts">
  import type { Settings } from '../../../shared/settings'
  import { settings } from '../stores/settings.svelte'

  interface Props {
    label: string
    /** Which setting it changes. */
    setting: 'libraryFolder' | 'backupFolder'
    /** The folder in use while the setting is empty. */
    fallback: string | undefined
    /** Title of the window that asks for the folder. */
    question: string
  }
  const { label, setting, fallback, question }: Props = $props()

  async function choose(): Promise<void> {
    const folder = await window.whylight.app.chooseFolder(question)
    if (folder) await settings.update({ [setting]: folder } satisfies Partial<Settings>)
  }
</script>

<div class="field">
  <span>{label}</span>
  <span class="path" title={settings.value[setting] ?? fallback}>
    {settings.value[setting] ?? fallback}
  </span>
  <button class="button" aria-label="Change {label.toLowerCase()}" onclick={() => void choose()}>
    Change
  </button>
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: 130px minmax(0, auto) auto;
    align-items: center;
    justify-content: start;
    gap: 12px;
  }
  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
