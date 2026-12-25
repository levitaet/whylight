<script lang="ts">
  import type { RestorePreview } from '../../../shared/backup'
  import { plural } from '../../../shared/text'
  import Dialog from '../components/Dialog.svelte'
  import { formatDateTime } from '../format'

  interface Props {
    preview: RestorePreview
    onclose: () => void
    onmerge: () => void
    onreplace: () => void
  }
  const { preview, onclose, onmerge, onreplace }: Props = $props()
  const isEmpty = $derived(preview.papers.current + preview.notes.current === 0)
</script>

<Dialog title="Restore this backup?" {onclose}>
  <p>Made {formatDateTime(preview.createdAt)}.</p>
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
  {#if preview.pdfsMissing > 0}
    <p>
      {plural(preview.pdfsMissing, 'PDF')} won't be there. Those papers show “PDF needed” until you drop
      in a copy.
    </p>
  {/if}
  {#if !isEmpty}
    <p class="muted">
      Merging keeps what you have and adds what's in the backup, for example from another computer.
      Replacing goes back to the backup, after backing up your current library.
    </p>
  {/if}
  {#snippet actions()}
    <button class="button" onclick={onclose}>Cancel</button>
    {#if isEmpty}
      <button class="button primary" onclick={onreplace}>Restore</button>
    {:else}
      <button class="button" onclick={onreplace}>Replace library</button>
      <button class="button primary" onclick={onmerge}>Merge…</button>
    {/if}
  {/snippet}
</Dialog>

<style>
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
