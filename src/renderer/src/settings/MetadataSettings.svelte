<script lang="ts">
  import { settings } from '../stores/settings.svelte'

  const orNull = (text: string): string | null => text.trim() || null

  const GROBID_ANSWERS = {
    checking: 'Checking…',
    yes: 'GROBID answers.',
    no: 'No answer. Is GROBID running at this address?'
  }
  let grobidAnswer = $state<keyof typeof GROBID_ANSWERS | null>(null)

  async function testGrobid(address: string): Promise<void> {
    grobidAnswer = 'checking'
    grobidAnswer = (await window.whylight.metadata.testGrobid(address)) ? 'yes' : 'no'
  }

  async function saveGrobid(address: string | null): Promise<void> {
    grobidAnswer = null
    await settings.update({ grobidUrl: address })
  }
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
  <div class="field">
    <label for="grobid">GROBID address</label>
    <input
      id="grobid"
      type="url"
      placeholder="Off"
      value={settings.value.grobidUrl ?? ''}
      onchange={(event) => void saveGrobid(orNull(event.currentTarget.value))}
    />
    {#if settings.value.grobidUrl}
      <span>
        <button class="button" onclick={() => void testGrobid(settings.value.grobidUrl!)}>
          Test connection
        </button>
        {#if grobidAnswer}<span role="status">{GROBID_ANSWERS[grobidAnswer]}</span>{/if}
      </span>
    {/if}
  </div>
  <p class="muted">
    GROBID reads titles and authors from hard PDFs, when all other sources fail. It is a separate
    program that you run yourself, usually at http://localhost:8070. The PDF is sent to this address
    and nowhere else.
  </p>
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
