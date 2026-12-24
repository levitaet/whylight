<script lang="ts">
  import { importer } from '../stores/importer.svelte'
  import Dialog from './Dialog.svelte'

  const current = $derived(importer.undecided[0])
</script>

{#if importer.progress}
  <div class="progress" role="status">
    Reading PDFs: {importer.progress.done} of {importer.progress.total}
    <progress value={importer.progress.done} max={importer.progress.total}></progress>
  </div>
{/if}

{#if current}
  {#key current.path}
    <Dialog title="Is this the same paper?" onclose={() => void importer.undecided.shift()}>
      <p>
        <strong>{current.fileName}</strong> looks like another version of
        <strong>{current.paperTitle}</strong>, which is in your library.
      </p>
      <p class="muted">As a new version, your highlights move to it by finding the same words.</p>
      {#snippet actions()}
        <button class="button" onclick={() => void importer.decide('separate')}>
          Add as a separate paper
        </button>
        <button class="button primary" onclick={() => void importer.decide('new-version')}>
          Add as a new version
        </button>
      {/snippet}
    </Dialog>
  {/key}
{/if}

<style>
  .progress {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 90;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 16px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  progress {
    width: 220px;
    accent-color: var(--accent);
  }
</style>
