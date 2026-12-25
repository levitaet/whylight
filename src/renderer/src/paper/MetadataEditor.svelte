<script lang="ts">
  import { untrack } from 'svelte'
  import type { AuthorEntry } from '../../../shared/commands'
  import type { FieldSource } from '../../../shared/entities'
  import { SOURCE_NAMES, type FieldAlternative, type LockableField } from '../../../shared/metadata'
  import { truncate } from '../../../shared/text'
  import type { PaperDetail } from '../../../shared/views'
  import Dialog from '../components/Dialog.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import AuthorListEditor from './AuthorListEditor.svelte'
  import { changedValues, draftOf, FIELD_INPUTS } from './bib-fields'
  import LockButton from './LockButton.svelte'

  interface Props {
    detail: PaperDetail
    onclose: () => void
  }
  const { detail, onclose }: Props = $props()

  // The form starts from the paper as it was when it opened, and saves only what changed since.
  const { paper, authors, venue } = untrack(() => detail)
  const entries = authors.map(
    ({
      personId,
      printedName,
      affiliation,
      isCorresponding,
      isEqualContribution
    }): AuthorEntry => ({
      personId,
      name: printedName,
      affiliation,
      isCorresponding,
      isEqualContribution
    })
  )
  const original = draftOf(paper)
  let draft = $state(draftOf(paper))
  let authorDraft = $state(structuredClone(entries))
  let venueDraft = $state(venue?.name ?? '')
  let alternatives = $state.raw<FieldAlternative[]>([])

  window.whylight.metadata
    .alternatives(paper.id)
    .then((found) => (alternatives = found))
    .catch((error) => toasts.error(error))

  const originOf = (field: LockableField): FieldSource | undefined =>
    detail.fieldSources.find((source) => source.field === field)

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    const values = changedValues(original, $state.snapshot(draft))
    const hasNewAuthors = JSON.stringify($state.snapshot(authorDraft)) !== JSON.stringify(entries)
    const hasNewVenue = venueDraft.trim() !== (venue?.name ?? '')
    if (Object.keys(values).length > 0 || hasNewAuthors || hasNewVenue) {
      const saved = await run('metadata.edit', {
        paperId: paper.id,
        values,
        authors: hasNewAuthors ? authorDraft : undefined,
        venue: hasNewVenue ? venueDraft : undefined
      })
      // Null means done. Undefined means it failed, so the form stays open.
      if (saved === undefined) return
      toasts.show('Metadata saved and locked', undoAction)
    }
    onclose()
  }
</script>

{#snippet lock(field: LockableField, label: string)}
  <LockButton paperId={paper.id} {field} {label} origin={originOf(field)} />
{/snippet}

<Dialog title="Edit metadata" isWide {onclose}>
  <p class="muted">Fields you change are locked, so a later lookup never overwrites them.</p>
  <form id="metadata-form" onsubmit={(event) => void save(event)}>
    {#each FIELD_INPUTS as { field, label, type } (field)}
      <div class="row">
        <label for="field-{field}">{label}</label>
        {#if type === 'long'}
          <textarea id="field-{field}" rows="1" bind:value={draft[field]}></textarea>
        {:else}
          <input
            id="field-{field}"
            type="text"
            inputmode={type === 'number' ? 'numeric' : undefined}
            pattern={type === 'number' ? '\\s*\\d*\\s*' : undefined}
            title={type === 'number' ? 'A whole number' : undefined}
            bind:value={draft[field]}
          />
        {/if}
        {@render lock(field, label)}
        {#each alternatives.filter((other) => other.field === field) as { source, value } (source)}
          {#if value !== draft[field]}
            <button
              type="button"
              class="alternative link-button"
              title={value}
              onclick={() => (draft[field] = value)}
            >
              {SOURCE_NAMES[source]}: {truncate(value, 80)}
            </button>
          {/if}
        {/each}
      </div>
      {#if field === 'title'}
        <div class="row">
          <span>Authors</span>
          <div><AuthorListEditor bind:authors={authorDraft} /></div>
          {@render lock('authors', 'Authors')}
        </div>
        <div class="row">
          <label for="field-venue">Venue</label>
          <input id="field-venue" type="text" bind:value={venueDraft} />
          {@render lock('venue', 'Venue')}
        </div>
      {/if}
    {/each}
  </form>
  {#snippet actions()}
    <button class="button" onclick={onclose}>Cancel</button>
    <button class="button primary" form="metadata-form">Save</button>
  {/snippet}
</Dialog>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 62vh;
    padding: 2px;
    overflow: auto;
  }
  .row {
    display: grid;
    grid-template-columns: 110px 1fr 28px;
    align-items: start;
    gap: 0 10px;
  }
  .row > :first-child {
    padding-top: 6px;
    color: var(--text-muted);
  }
  textarea {
    field-sizing: content;
    max-height: 200px;
    resize: none;
  }
  .alternative {
    grid-column: 2;
    padding: 2px 0;
    font-size: 12px;
  }
</style>
