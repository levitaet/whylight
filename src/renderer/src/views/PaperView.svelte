<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open'
  import type { AuthorOrder, Highlight, ReadingStatus } from '../../../shared/entities'
  import { READING_STATUS_LABELS } from '../../../shared/reading'
  import type { PaperDetail, PaperExtras } from '../../../shared/views'
  import ItemHistory from '../components/ItemHistory.svelte'
  import HighlightList from '../components/HighlightList.svelte'
  import { formatDate } from '../format'
  import ContextCard from '../paper/ContextCard.svelte'
  import CustomFields from '../paper/CustomFields.svelte'
  import FileList from '../paper/FileList.svelte'
  import HandwrittenNotes from '../paper/HandwrittenNotes.svelte'
  import MatchDialog from '../paper/MatchDialog.svelte'
  import MetadataEditor from '../paper/MetadataEditor.svelte'
  import MetadataStatus from '../paper/MetadataStatus.svelte'
  import NoteList from '../paper/NoteList.svelte'
  import PaperGroups from '../paper/PaperGroups.svelte'
  import ReadingHistory from '../paper/ReadingHistory.svelte'
  import CiteDialog from '../research/CiteDialog.svelte'
  import LinkList from '../research/LinkList.svelte'
  import LinkPicker from '../research/LinkPicker.svelte'
  import { liveClips, liveLinks } from '../research/queries'
  import ReportDialog from '../research/ReportDialog.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const { paperId }: { paperId: string } = $props()

  const AUTHOR_ORDERS: { value: AuthorOrder; label: string }[] = [
    { value: 'unknown', label: 'Order not known' },
    { value: 'contribution', label: 'By contribution' },
    { value: 'contribution_senior_last', label: 'By contribution, senior author last' },
    { value: 'equal_first', label: 'Shared first authors' },
    { value: 'alphabetical', label: 'Alphabetical' }
  ]

  const query = new LiveQuery<PaperDetail | null>(
    () => window.whylight.library.get(paperId),
    ['papers', 'files', 'paper_authors', 'people', 'venues', 'field_sources', 'read_throughs'],
    null
  )
  const highlights = new LiveQuery<Highlight[]>(
    () => window.whylight.highlights.list(paperId),
    ['highlights'],
    []
  )
  const extras = new LiveQuery<PaperExtras>(
    () => window.whylight.organize.paperExtras(paperId),
    ['notes', 'custom_values'],
    { notes: [], values: [] }
  )
  const links = liveLinks(() => paperId)
  const clips = liveClips(() => paperId)
  let dialog = $state<'match' | 'edit' | 'report' | 'cite' | 'link' | null>(null)
  let showsHistory = $state(false)

  const detail = $derived(query.value)
  const webLinks = $derived.by(() => {
    if (!detail) return []
    const { doi, arxivId, openAccessUrl } = detail.paper
    return [
      doi && { label: `doi:${doi}`, url: `https://doi.org/${doi}` },
      arxivId && { label: `arXiv:${arxivId}`, url: `https://arxiv.org/abs/${arxivId}` },
      openAccessUrl && { label: 'Free PDF', url: openAccessUrl }
    ].filter((link) => typeof link === 'object' && link !== null)
  })

  async function remove(): Promise<void> {
    await run('paper.remove', { ids: [paperId] })
    toasts.show('Deleted 1 paper', undoAction)
    navigation.go({ name: 'library' })
  }
</script>

{#if detail}
  {@const { paper, authors, venue } = detail}
  <div class="view">
    <header>
      <h1>{detail.title}</h1>
      {#if paper.subtitle}<p class="subtitle">{paper.subtitle}</p>{/if}
      {#if authors.length > 0}
        <p class="authors">
          {#each authors as { id, personId, printedName, isEqualContribution, isCorresponding }, index (id)}
            <button
              class="link-button"
              onclick={() => navigation.go({ name: 'person', personId })}
              title={isCorresponding ? 'Corresponding author' : undefined}
              >{printedName}{isEqualContribution ? '*' : ''}</button
            >{index < authors.length - 1 ? ', ' : ''}
          {/each}
        </p>
      {/if}
      <p class="facts muted">
        {#if venue}
          <button
            class="link-button"
            title={venue.name}
            onclick={() => navigation.go({ name: 'venue', venueId: venue.id })}
            >{venue.abbreviation ?? venue.name}</button
          >
        {/if}
        {#if paper.year}<span>{paper.year}</span>{/if}
        {#if paper.pages}<span>pp. {paper.pages}</span>{/if}
        {#if paper.citationCount !== null}
          <span title={paper.citationCountAt ? `On ${formatDate(paper.citationCountAt)}` : ''}>
            {paper.citationCount.toLocaleString()} citations
          </span>
        {/if}
        {#each webLinks as { label, url } (label)}
          <a href={url} target="_blank" rel="noreferrer">{label}</a>
        {/each}
      </p>
      {#if authors.length > 1}
        <label class="order muted">
          Author order
          <select
            value={paper.authorOrder}
            onchange={(event) =>
              void run('paper.update', {
                ids: [paperId],
                patch: { authorOrder: event.currentTarget.value as AuthorOrder }
              })}
          >
            {#each AUTHOR_ORDERS as { value, label } (value)}<option {value}>{label}</option>{/each}
          </select>
        </label>
      {/if}
    </header>

    <div class="actions">
      <button class="button primary" onclick={() => navigation.go({ name: 'reader', paperId })}
        ><BookOpen size={16} /> Read</button
      >
      <button class="button" onclick={() => (dialog = 'edit')}>Edit metadata</button>
      <button class="button" onclick={() => (dialog = 'match')}>Find metadata</button>
      <button class="button" onclick={() => (dialog = 'report')}>Report</button>
      <button class="button" onclick={() => (dialog = 'cite')}>Cite</button>
      <button class="button danger" onclick={() => void remove()}>Delete</button>
      <select
        aria-label="Reading status"
        value={paper.status}
        onchange={({ currentTarget }) =>
          void run('paper.update', {
            ids: [paperId],
            patch: { status: currentTarget.value as ReadingStatus }
          })}
      >
        {#each Object.entries(READING_STATUS_LABELS) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </div>

    <div class="organized"><PaperGroups {paperId} /></div>

    <MetadataStatus
      {paperId}
      state={paper.metadataState}
      onsearch={() => (dialog = 'match')}
      onedit={() => (dialog = 'edit')}
    />

    {#if paper.abstract}
      <section>
        <h2>Abstract</h2>
        <p class="abstract">{paper.abstract}</p>
      </section>
    {/if}

    <CustomFields {paperId} values={extras.value.values} />
    <ContextCard {paper} />

    {#if highlights.value.length > 0}
      <section>
        <h2>Highlights</h2>
        <HighlightList highlights={highlights.value} />
      </section>
    {/if}

    <section>
      {#if links.value.length > 0}
        <h2>Links</h2>
        <LinkList links={links.value} showsOrigin />
      {/if}
      <button class="link-button" onclick={() => (dialog = 'link')}>
        Link to another paper or highlight
      </button>
    </section>

    <NoteList
      {paperId}
      notes={extras.value.notes}
      clips={clips.value.filter(({ isInExtraNotes }) => isInExtraNotes)}
    />
    <HandwrittenNotes {paperId} files={detail.files.filter(({ kind }) => kind === 'notes')} />

    <ReadingHistory {paperId} readThroughs={detail.readThroughs} highlights={highlights.value} />

    <FileList {paperId} files={detail.files.filter(({ kind }) => kind === 'paper')} />

    <section>
      <button class="link-button" onclick={() => (showsHistory = !showsHistory)}>
        {showsHistory ? 'Hide history' : 'Show history'}
      </button>
      {#if showsHistory}<ItemHistory table="papers" id={paperId} />{/if}
    </section>
  </div>

  {#if dialog === 'edit'}
    <MetadataEditor {detail} onclose={() => (dialog = null)} />
  {:else if dialog === 'match'}
    <MatchDialog {paperId} onclose={() => (dialog = null)} onedit={() => (dialog = 'edit')} />
  {:else if dialog === 'report'}
    <ReportDialog {paperId} onclose={() => (dialog = null)} />
  {:else if dialog === 'cite'}
    <CiteDialog {paperId} citationKey={paper.citationKey} onclose={() => (dialog = null)} />
  {:else if dialog === 'link'}
    <LinkPicker from={{ type: 'paper', id: paperId }} onclose={() => (dialog = null)} />
  {/if}
{/if}

<style>
  .view {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .view > :global(*) {
    width: 100%;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  h1 {
    font-size: 26px;
    text-wrap: balance;
  }
  .subtitle {
    font: 400 17px/1.4 var(--font-reading);
  }
  .authors {
    font-size: 15px;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
  }
  a {
    color: var(--accent);
  }
  .order {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .organized {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  section {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 8px;
  }
  .abstract {
    font: 400 15px/1.6 var(--font-reading);
  }
</style>
