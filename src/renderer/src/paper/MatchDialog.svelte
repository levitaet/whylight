<script lang="ts">
  import { parseIdentifier } from '../../../shared/identifiers'
  import { SOURCE_NAMES, type CandidateList, type SourceRecord } from '../../../shared/metadata'
  import Dialog from '../components/Dialog.svelte'
  import { formatAuthors } from '../format'
  import { undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperId: string
    onclose: () => void
    onedit: () => void
  }
  const { paperId, onclose, onedit }: Props = $props()

  let query = $state('')
  let results = $state.raw<CandidateList | null>(null)
  let isBusy = $state(false)
  let problem = $state<string | null>(null)

  void search()

  /** Runs one request at a time and shows its problem here, not behind the dialog. */
  async function attempt(work: () => Promise<void>): Promise<void> {
    isBusy = true
    problem = null
    try {
      await work()
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error)
    } finally {
      isBusy = false
    }
  }

  function search(): Promise<void> {
    return attempt(async () => {
      if (parseIdentifier(query)) {
        if (await window.whylight.metadata.useIdentifier(paperId, query)) finish()
        else problem = 'No source knows this identifier.'
        return
      }
      results = await window.whylight.metadata.search(paperId, query)
      query = results.query
    })
  }

  function choose({ source, externalId }: SourceRecord): Promise<void> {
    return attempt(async () => {
      await window.whylight.metadata.choose(paperId, source, externalId)
      finish()
    })
  }

  function finish(): void {
    toasts.show('Metadata filled in', undoAction)
    onclose()
  }

  const describe = ({ authors, venue, values }: SourceRecord): string =>
    [
      formatAuthors(authors.map(({ name }) => name)),
      [venue?.abbreviation ?? venue?.name, values.year].filter(Boolean).join(' ')
    ]
      .filter(Boolean)
      .join(' · ')
</script>

<Dialog title="Find metadata" isWide {onclose}>
  <form
    onsubmit={(event) => {
      event.preventDefault()
      void search()
    }}
  >
    <input
      type="search"
      aria-label="Title, DOI or arXiv id"
      placeholder="Title, DOI or arXiv id"
      bind:value={query}
    />
    <button class="button" disabled={isBusy}>Search</button>
  </form>

  <div class="results" aria-busy={isBusy}>
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    {#if isBusy}
      <p class="muted">Asking the sources…</p>
    {:else if results}
      <ul>
        {#each results.candidates as { record, score } (`${record.source} ${record.externalId}`)}
          <li>
            <div class="text">
              <span class="title">{record.values.title}</span>
              <span class="muted">{describe(record)}</span>
              <span class="muted">
                {Math.round(score * 100)}% title match · {SOURCE_NAMES[record.source]}
              </span>
            </div>
            <button class="button" onclick={() => void choose(record)}>Use this</button>
          </li>
        {:else}
          <li><strong>Metadata not found</strong></li>
        {/each}
      </ul>
      {#if results.unavailable.length > 0}
        <p class="muted">
          No answer from {results.unavailable.map((source) => SOURCE_NAMES[source]).join(', ')}.
        </p>
      {/if}
    {/if}
  </div>
  {#snippet actions()}
    <button class="button" onclick={onedit}>Add manually</button>
    <button class="button" onclick={onclose}>Close</button>
  {/snippet}
</Dialog>

<style>
  form {
    display: flex;
    gap: 8px;
  }
  form input {
    flex: 1;
  }
  .results {
    min-height: 220px;
    max-height: 52vh;
    overflow: auto;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 2px;
    border-bottom: 1px solid var(--border);
  }
  .text {
    flex: 1;
    display: flex;
    flex-direction: column;
    font-size: 13px;
  }
  .title {
    font: 500 15px/1.4 var(--font-reading);
  }
  .problem {
    color: var(--danger);
  }
</style>
