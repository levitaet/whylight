<script lang="ts">
  import type { PersonPatch } from '../../../shared/commands'
  import type { PersonDetail, PersonSummary } from '../../../shared/views'
  import { plural } from '../../../shared/text'
  import EditableField from '../components/EditableField.svelte'
  import MergeDialog from '../components/MergeDialog.svelte'
  import PaperLinks from '../components/PaperLinks.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const { personId }: { personId: string } = $props()

  type TextField = Exclude<keyof PersonPatch, 'name' | 'familyName'>
  const FIELDS: { field: TextField; label: string; isLong?: boolean }[] = [
    { field: 'affiliation', label: 'Affiliation' },
    { field: 'homepage', label: 'Homepage' },
    { field: 'orcid', label: 'ORCID' },
    { field: 'dblpId', label: 'DBLP id' },
    { field: 'notes', label: 'My notes', isLong: true }
  ]

  const query = new LiveQuery<PersonDetail | null>(
    () => window.whylight.profiles.person(personId),
    ['people', 'paper_authors', 'papers', 'venues'],
    null
  )
  let others = $state.raw<PersonSummary[] | null>(null)

  const save = (patch: PersonPatch): void => void run('person.update', { id: personId, patch })

  async function chooseOther(): Promise<void> {
    others = (await window.whylight.profiles.people()).filter(({ id }) => id !== personId)
  }

  async function merge(mergeId: string): Promise<void> {
    others = null
    await run('person.merge', { keepId: personId, mergeId })
    toasts.show('Authors merged', undoAction)
  }
</script>

{#if query.value}
  {@const { person, papers } = query.value}
  <div class="view">
    <header class="view-header">
      <h1>{person.name}</h1>
      <button class="button" onclick={() => void chooseOther()}>Merge a duplicate</button>
    </header>
    {#if person.nameVariants.length > 0}
      <p class="muted">Also printed as {person.nameVariants.join(', ')}</p>
    {/if}
    <p class="links">
      {#if person.orcid}
        <a href="https://orcid.org/{person.orcid}" target="_blank" rel="noreferrer">ORCID</a>
      {/if}
      {#if person.dblpId}
        <a href="https://dblp.org/pid/{person.dblpId}.html" target="_blank" rel="noreferrer">DBLP</a
        >
      {/if}
      {#if person.homepage}
        <a href={person.homepage} target="_blank" rel="noreferrer">Homepage</a>
      {/if}
    </p>
    <section>
      <EditableField label="Name" value={person.name} onsave={(name) => name && save({ name })} />
      {#each FIELDS as { field, label, isLong } (field)}
        <EditableField
          {label}
          {isLong}
          value={person[field]}
          onsave={(value) => save({ [field]: value })}
        />
      {/each}
    </section>
    <section>
      <h2>In your library</h2>
      <PaperLinks
        papers={papers.map(({ id, title, year, venue, position, authorCount }) => ({
          id,
          title,
          detail: [[venue, year].filter(Boolean).join(' '), `author ${position} of ${authorCount}`]
            .filter(Boolean)
            .join(' · ')
        }))}
      />
    </section>
  </div>

  {#if others}
    <MergeDialog
      title="Merge into {person.name}"
      explanation="The chosen entry disappears and its papers move here. You can undo it."
      entries={others.map(({ id, name, affiliation, paperCount }) => ({
        id,
        name,
        detail: [affiliation, plural(paperCount, 'paper')].filter(Boolean).join(' · ')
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
  .links {
    display: flex;
    gap: 14px;
    margin: 6px 0 18px;
  }
  a {
    color: var(--accent);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 28px;
  }
</style>
