<script lang="ts">
  import { settings } from '../stores/settings.svelte'

  const orNull = (text: string): string | null => text.trim() || null
</script>

<section>
  <h2>Metadata</h2>
  <p class="muted">
    Titles, authors and venues come from Crossref, DBLP, OpenAlex, Semantic Scholar and arXiv. Only
    the paper's id or title is sent, never your notes or the PDF.
  </p>
  <label class="check">
    <input
      type="checkbox"
      checked={settings.value.lookUpAutomatically}
      onchange={(event) => settings.update({ lookUpAutomatically: event.currentTarget.checked })}
    />
    Look up new papers automatically
  </label>
  <label class="field">
    <span>Contact email</span>
    <input
      type="email"
      placeholder="Optional"
      value={settings.value.contactEmail ?? ''}
      onchange={(event) => settings.update({ contactEmail: orNull(event.currentTarget.value) })}
    />
    <span class="muted">Sent to Crossref and OpenAlex, which then answer faster.</span>
  </label>
  <label class="field">
    <span>OpenAlex key</span>
    <input
      type="password"
      placeholder="Optional"
      autocomplete="off"
      value={settings.value.openAlexKey ?? ''}
      onchange={(event) => settings.update({ openAlexKey: orNull(event.currentTarget.value) })}
    />
    <span class="muted">Stays on this computer and out of backups.</span>
  </label>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .field {
    display: grid;
    grid-template-columns: 130px 240px auto;
    align-items: center;
    justify-content: start;
    gap: 12px;
  }
  .check {
    display: flex;
    gap: 8px;
  }
</style>
