<script lang="ts">
  import type { AppInfo } from '../../../shared/api'
  import type { RestorePreview } from '../../../shared/backup'
  import type { PdfBackupMode } from '../../../shared/settings'
  import { plural } from '../../../shared/text'
  import { formatDateTime } from '../format'
  import { settings } from '../stores/settings.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import Dialog from './Dialog.svelte'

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
      const missing = pdfsMissing > 0 ? ` ${plural(pdfsMissing, 'PDF')} still needed.` : ''
      toasts.show(`Library restored.${missing}`)
    })

  async function chooseFolder(): Promise<void> {
    const backupFolder = await window.whylight.app.chooseFolder('Where should backups go?')
    if (backupFolder) await settings.update({ backupFolder })
  }
</script>

<section>
  <h2>Backups</h2>
  <p class="muted">
    A backup holds everything except the PDFs. Point it at a synced folder, such as Google Drive, to
    keep it off this computer.
  </p>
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
  <label class="check">
    <input
      type="checkbox"
      checked={settings.value.autoBackup}
      onchange={(event) => settings.update({ autoBackup: event.currentTarget.checked })}
    />
    Back up when Whylight closes, and keep the last {settings.value.autoBackupCount}
  </label>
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
  {@const { path, createdAt, pdfsMissing } = preview}
  <Dialog title="Replace your library with this backup?" onclose={() => (preview = null)}>
    <p>Made {formatDateTime(createdAt)}.</p>
    <table>
      <thead><tr><td></td><th>Now</th><th>In the backup</th></tr></thead>
      <tbody>
        {#each ['papers', 'highlights', 'notes'] as const as name (name)}
          <tr>
            <th>{name}</th>
            <td>{preview[name].current}</td>
            <td>{preview[name].backup}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if pdfsMissing > 0}
      <p>
        {plural(pdfsMissing, 'PDF')} won't be there. Those papers show “PDF needed” until you drop in
        a copy.
      </p>
    {/if}
    <p class="muted">Your current library is backed up first, so you can come back to it.</p>
    {#snippet actions()}
      <button class="button" onclick={() => (preview = null)}>Cancel</button>
      <button class="button primary" onclick={() => void restore(path)}>Replace library</button>
    {/snippet}
  </Dialog>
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
  table {
    border-collapse: collapse;
  }
  th,
  td {
    padding: 4px 16px 4px 0;
    text-align: left;
    font-weight: 400;
  }
  tbody th {
    text-transform: capitalize;
    color: var(--text-muted);
  }
</style>
