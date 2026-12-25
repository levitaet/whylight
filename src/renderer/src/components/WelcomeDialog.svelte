<script lang="ts">
  import type { AppInfo } from '../../../shared/api'
  import FolderField from '../settings/FolderField.svelte'
  import { settings } from '../stores/settings.svelte'
  import Dialog from './Dialog.svelte'

  let info = $state<AppInfo>()
  void window.whylight.app.info().then((value) => (info = value))

  let email = $state('')
  let looksUp = $state(settings.value.lookUpAutomatically)

  /** Closing it any way keeps the suggestions. Everything can be changed in Settings. */
  function finish(): void {
    void settings.update({
      isSetUp: true,
      lookUpAutomatically: looksUp,
      contactEmail: email.trim() || null
    })
  }
</script>

<Dialog title="Welcome to Whylight" isWide onclose={finish}>
  <p>
    Read papers, and write down why each highlight matters. Everything stays on this computer. You
    can change all of this later in Settings.
  </p>
  <FolderField
    label="PDFs"
    setting="libraryFolder"
    fallback={info?.libraryFolder}
    question="Where should PDFs live?"
  />
  <FolderField
    label="Backups"
    setting="backupFolder"
    fallback={info?.backupFolder}
    question="Where should backups go?"
  />
  <p class="muted">
    A backup is made each time you close Whylight after changing something. Pick a synced folder,
    such as Google Drive, to have a copy off this computer.
  </p>
  <label class="check">
    <input type="checkbox" bind:checked={looksUp} />
    Look up titles and authors of new papers online
  </label>
  <p class="muted">
    This asks Crossref, DBLP, OpenAlex, Semantic Scholar and arXiv. Only the paper's id or title is
    sent, never your notes or the PDF.
  </p>
  {#if looksUp}
    <label class="email">
      <span>Contact email</span>
      <input type="email" placeholder="Optional" bind:value={email} />
      <span class="muted">Sent to Crossref and OpenAlex, which then answer faster.</span>
    </label>
  {/if}
  {#snippet actions()}
    <button class="button primary" onclick={finish}>Start reading</button>
  {/snippet}
</Dialog>

<style>
  .check {
    display: flex;
    gap: 8px;
  }
  .email {
    display: grid;
    grid-template-columns: 130px 240px auto;
    align-items: center;
    justify-content: start;
    gap: 12px;
  }
</style>
