<script lang="ts">
  import type { VenuePatch } from '../../../shared/commands'
  import type { VenueType } from '../../../shared/entities'
  import { plural } from '../../../shared/text'
  import type { VenueDetail, VenueSummary } from '../../../shared/views'
  import EditableField from '../components/EditableField.svelte'
  import MergeDialog from '../components/MergeDialog.svelte'
  import PaperLinks from '../components/PaperLinks.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const { venueId }: { venueId: string } = $props()

  const TYPES: { value: VenueType; label: string }[] = [
    { value: 'conference', label: 'Conference' },
    { value: 'journal', label: 'Journal' },
    { value: 'workshop', label: 'Workshop' },
    { value: 'preprint', label: 'Preprint server' },
    { value: 'book', label: 'Book' },
    { value: 'other', label: 'Other' }
  ]
  type TextField = Exclude<keyof VenuePatch, 'name' | 'type'>
  const FIELDS: { field: TextField; label: string; hint?: string; isLong?: boolean }[] = [
    { field: 'abbreviation', label: 'Short name' },
    { field: 'publisher', label: 'Publisher' },
    { field: 'website', label: 'Website' },
    { field: 'issn', label: 'ISSN' },
    { field: 'rank', label: 'Rank', hint: 'Such as CORE A* or Q1' },
    { field: 'notes', label: 'My notes', isLong: true }
  ]

  const query = new LiveQuery<VenueDetail | null>(
    () => window.whylight.profiles.venue(venueId),
    ['venues', 'papers'],
    null
  )
  let others = $state.raw<VenueSummary[] | null>(null)

  const save = (patch: VenuePatch): void => void run('venue.update', { id: venueId, patch })

  async function chooseOther(): Promise<void> {
    others = (await window.whylight.profiles.venues()).filter(({ id }) => id !== venueId)
  }

  async function merge(mergeId: string): Promise<void> {
    others = null
    await run('venue.merge', { keepId: venueId, mergeId })
    toasts.show('Venues merged', undoAction)
  }
</script>

{#if query.value}
  {@const { venue, papers } = query.value}
  <div class="view">
    <header class="view-header">
      <h1>{venue.name}</h1>
      <button class="button" onclick={() => void chooseOther()}>Merge a duplicate</button>
    </header>
    {#if venue.aliases.length > 0}
      <p class="aliases muted">Also known as {venue.aliases.join(', ')}</p>
    {/if}
    <section>
      <EditableField label="Name" value={venue.name} onsave={(name) => name && save({ name })} />
      <label class="type">
        <span class="muted">Type</span>
        <select
          value={venue.type ?? ''}
          onchange={(event) =>
            save({ type: (event.currentTarget.value || null) as VenueType | null })}
        >
          <option value="">Not known</option>
          {#each TYPES as { value, label } (value)}<option {value}>{label}</option>{/each}
        </select>
      </label>
      {#each FIELDS as { field, label, hint, isLong } (field)}
        <EditableField
          {label}
          {isLong}
          placeholder={hint}
          value={venue[field]}
          onsave={(value) => save({ [field]: value })}
        />
      {/each}
    </section>
    <section>
      <h2>In your library</h2>
      <PaperLinks
        papers={papers.map(({ id, title, year }) => ({ id, title, detail: String(year ?? '') }))}
      />
    </section>
  </div>

  {#if others}
    <MergeDialog
      title="Merge into {venue.name}"
      explanation="The chosen entry disappears and its papers move here. You can undo it."
      entries={others.map(({ id, name, abbreviation, paperCount }) => ({
        id,
        name,
        detail: [abbreviation, plural(paperCount, 'paper')].filter(Boolean).join(' · ')
      }))}
      onmerge={(id) => void merge(id)}
      onclose={() => (others = null)}
    />
  {/if}
{/if}

<style>
  .view > :global(*) {
    max-width: 780px;
  }
  .aliases {
    margin-bottom: 18px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 28px;
  }
  .type {
    display: grid;
    grid-template-columns: 130px auto;
    align-items: center;
    justify-content: start;
    gap: 12px;
  }
</style>
