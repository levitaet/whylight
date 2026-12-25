<script lang="ts">
  import type { AppInfo } from '../../../shared/api'
  import type { MergeChoices, MergeSummary, RestorePreview } from '../../../shared/backup'
  import type { PdfBackupMode } from '../../../shared/settings'
  import { plural } from '../../../shared/text'
  import { settings } from '../stores/settings.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import { undoAction } from '../stores/history.svelte'
  import MergeBackupDialog from './MergeBackupDialog.svelte'
  import RestoreDialog from './RestoreDialog.svelte'

  interface Props {
    info: AppInfo | undefined
  }
  const { info }: Props = $props()

  const MODES: { value: PdfBackupMode; label: string }[] = [
    { value: 'marked', label: 'Only papers marked “Keep a copy”' },
    { value: 'all', label: 'All papers' },
    { value: 'none', label: 'None' }
  ]

  let isBusy = $state(false)
  let preview = $state<RestorePreview | null>(null)
  let merging = $state<{ path: string; summary: MergeSummary } | null>(null)

  const stillNeeded = (pdfs: number): string =>
    pdfs > 0 ? ` ${plural(pdfs, 'PDF')} still needed.` : ''

  /** One backup or restore at a time. */
  async function busy(action: () => Promise<void>): Promise<void> {
    isBusy = true
    try {
      await action()
    } catch (error) {
      toasts.error(error)
    } finally {
      isBusy = false
    }
  }

  const backUp = (): Promise<void> =>
    busy(async () => {
      const { path, pdfsMissing } = await window.whylight.backup.create()
      const missing = pdfsMissing > 0 ? ` ${plural(pdfsMissing, 'PDF')} could not be copied.` : ''
      toasts.show(`Backed up to ${path}.${missing}`)
    })

  const choose = (): Promise<void> =>
    busy(async () => {
      preview = await window.whylight.backup.choose()
    })

  const restore = (path: string): Promise<void> =>
    busy(async () => {
      preview = null
      const { pdfsMissing } = await window.whylight.backup.restore(path)
      toasts.show(`Library restored.${stillNeeded(pdfsMissing)}`)
    })

  const prepareMerge = (path: string): Promise<void> =>
    busy(async () => {
      preview = null
      merging = { path, summary: await window.whylight.backup.previewMerge(path) }
    })

  const merge = (path: string, choices: MergeChoices): Promise<void> =>
    busy(async () => {
      merging = null
      const { pdfsMissing } = await window.whylight.backup.merge(path, choices)
      toasts.show(`Backup merged.${stillNeeded(pdfsMissing)}`, undoAction)
    })

  async function keep(input: HTMLInputElement): Promise<void> {
    const autoBackupCount = Math.min(99, Math.max(1, Math.round(input.valueAsNumber || 1)))
    input.value = String(autoBackupCount)
    await settings.update({ autoBackupCount })
  }

  async function chooseFolder(): Promise<void> {
    const backupFolder = await window.whylight.app.chooseFolder('Where should backups go?')
    if (backupFolder) await settings.update({ backupFolder })
  }
</script>

<section>
  <h2>Backups</h2>
  <p class="muted">
    A backup holds everything except the PDFs. Point it at a synced folder, such as Google Drive, to
    have a copy off this computer.
  </p>
  {#if info?.dataSyncedBy}
    <p class="warning">
      Whylight's database is in a folder that {info.dataSyncedBy} syncs. Syncing a database while it's
      in use can damage it. Keep it in a folder that stays on this computer, and sync the backups.
    </p>
  {/if}
  <div class="field">
    <span>Folder</span>
    <span class="path">{settings.value.backupFolder ?? info?.backupFolder}</span>
    <button class="button" onclick={() => void chooseFolder()}>Change</button>
  </div>
  <label class="field">
    <span>Also copy PDFs</span>
    <select
      value={settings.value.pdfBackupMode}
      onchange={(event) =>
        settings.update({ pdfBackupMode: event.currentTarget.value as PdfBackupMode })}
    >
      {#each MODES as { value, label } (value)}<option {value}>{label}</option>{/each}
    </select>
  </label>
  <div class="check">
    <label>
      <input
        type="checkbox"
        checked={settings.value.autoBackup}
        onchange={(event) => settings.update({ autoBackup: event.currentTarget.checked })}
      />
      Back up when Whylight closes
    </label>
    <label>
      and keep the last
      <input
        type="number"
        min="1"
        max="99"
        disabled={!settings.value.autoBackup}
        value={settings.value.autoBackupCount}
        onchange={(event) => void keep(event.currentTarget)}
      />
    </label>
  </div>
  <div class="buttons">
    <button class="button primary" disabled={isBusy} onclick={() => void backUp()}>
      Back up now
    </button>
    <button class="button" disabled={isBusy} onclick={() => void choose()}>
      Restore a backup…
    </button>
  </div>
</section>

{#if preview}
  {@const { path } = preview}
  <RestoreDialog
    {preview}
    onclose={() => (preview = null)}
    onmerge={() => void prepareMerge(path)}
    onreplace={() => void restore(path)}
  />
{/if}
{#if merging}
  {@const { path, summary } = merging}
  <MergeBackupDialog
    {summary}
    onclose={() => (merging = null)}
    onmerge={(choices) => void merge(path, choices)}
  />
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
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
  .check,
  .buttons {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .check input[type='number'] {
    width: 60px;
  }
  .warning {
    padding: 10px 12px;
    border: 1px solid var(--danger);
    border-radius: 8px;
  }
</style>
