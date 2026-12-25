<script lang="ts">
  import type { ProjectPatch } from '../../../shared/commands'
  import type { Project } from '../../../shared/entities'
  import type { PaperGraph as PaperGraphData } from '../../../shared/research'
  import type { HighlightInPaper, PaperSummary } from '../../../shared/views'
  import EditableField from '../components/EditableField.svelte'
  import HighlightList from '../components/HighlightList.svelte'
  import PaperPicker from '../components/PaperPicker.svelte'
  import { formatAuthors } from '../format'
  import { createMatrix } from '../research/create-matrix'
  import PaperGraph from '../research/PaperGraph.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const { projectId }: { projectId: string } = $props()

  const query = new LiveQuery<{ project: Project; paperIds: string[] } | null>(
    () => window.whylight.organize.project(projectId),
    ['projects', 'project_papers'],
    null
  )
  const library = new LiveQuery<PaperSummary[]>(
    () => window.whylight.library.list(),
    ['papers', 'files', 'highlights', 'paper_authors', 'venues'],
    []
  )
  const highlights = new LiveQuery<HighlightInPaper[]>(
    () => window.whylight.highlights.ofProject(projectId),
    ['highlights', 'project_papers', 'papers'],
    []
  )
  const graph = new LiveQuery<PaperGraphData>(
    () => window.whylight.research.projectGraph(projectId),
    ['links', 'link_types', 'project_papers', 'papers', 'highlights'],
    { nodes: [], edges: [] }
  )
  let isAdding = $state(false)

  const papers = $derived(library.value.filter(({ id }) => query.value?.paperIds.includes(id)))
  const openQuestions = $derived(
    highlights.value.filter(({ questionStatus }) => questionStatus === 'open')
  )

  const save = (patch: ProjectPatch): void => void run('project.update', { id: projectId, patch })
  const setPapers = (paperIds: string[], isMember: boolean): unknown =>
    run('project.setPapers', { projectId, paperIds, isMember })

  async function exportCitations(): Promise<void> {
    const name = query.value?.project.name ?? 'references'
    try {
      const path = await window.whylight.exports.saveBibtex(
        papers.map(({ id }) => id),
        name
      )
      if (path) toasts.show(`Saved to ${path}`)
    } catch (error) {
      toasts.error(error)
    }
  }

  async function remove(): Promise<void> {
    await run('project.remove', { id: projectId })
    toasts.show('Project deleted. Its papers stay in your library.', undoAction)
    navigation.go({ name: 'projects' })
  }
</script>

{#if query.value}
  {@const { project } = query.value}
  <div class="view">
    <header class="view-header">
      <h1>{project.name}</h1>
      <button
        class="button"
        disabled={papers.length === 0}
        onclick={() => void createMatrix(project.name, { type: 'project', id: projectId })}
        >Compare papers</button
      >
      <button class="button" disabled={papers.length === 0} onclick={() => void exportCitations()}>
        Export citations
      </button>
      <button
        class="button"
        onclick={() => save({ status: project.status === 'active' ? 'archived' : 'active' })}
      >
        {project.status === 'active' ? 'Archive' : 'Reopen'}
      </button>
      <button class="button danger" onclick={() => void remove()}>Delete</button>
    </header>

    <section>
      <EditableField label="Name" value={project.name} onsave={(name) => name && save({ name })} />
      <EditableField
        label="About"
        placeholder="The question this project answers"
        isLong
        value={project.description}
        onsave={(description) => save({ description })}
      />
      <label class="deadline">
        <span class="muted">Deadline</span>
        <input
          type="date"
          value={project.deadline ?? ''}
          onchange={({ currentTarget }) => save({ deadline: currentTarget.value || null })}
        />
      </label>
    </section>

    {#if openQuestions.length > 0}
      <section>
        <h2>Open questions ({openQuestions.length})</h2>
        <HighlightList highlights={openQuestions} limit={10} />
      </section>
    {/if}

    <section>
      <h2>Papers ({papers.length})</h2>
      <ul>
        {#each papers as { id, title, authors, venue, year } (id)}
          <li>
            <button class="paper" onclick={() => navigation.go({ name: 'paper', paperId: id })}>
              <span class="title">{title}</span>
              <span class="muted">
                {[formatAuthors(authors), [venue, year].filter(Boolean).join(' ')]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
            <button class="link-button" onclick={() => setPapers([id], false)}>Remove</button>
          </li>
        {/each}
      </ul>
      <button class="link-button" onclick={() => (isAdding = true)}>Add papers</button>
    </section>

    {#if graph.value.edges.length > 0}
      <section>
        <h2>How they connect</h2>
        <PaperGraph graph={graph.value} />
      </section>
    {/if}

    {#if highlights.value.length > 0}
      <section>
        <h2>Highlights ({highlights.value.length})</h2>
        <button
          class="link-button"
          onclick={() =>
            navigation.go({
              name: 'search',
              query: { text: '', filters: { project: [projectId] } }
            })}>Filter and search them</button
        >
        <HighlightList highlights={highlights.value} limit={15} />
      </section>
    {/if}
  </div>

  {#if isAdding}
    <PaperPicker
      title="Add papers to {project.name}"
      papers={library.value.filter(({ id }) => !query.value?.paperIds.includes(id))}
      onpick={(ids) => {
        isAdding = false
        setPapers(ids, true)
      }}
      onclose={() => (isAdding = false)}
    />
  {/if}
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 8px;
    margin-bottom: 28px;
  }
  section > :global(.field) {
    width: 100%;
  }
  .deadline {
    display: grid;
    grid-template-columns: 130px auto;
    align-items: baseline;
    gap: 12px;
  }
  ul {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    border-bottom: 1px solid var(--border);
  }
  .paper {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 8px;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .paper:hover {
    background: var(--surface-sunken);
  }
  .title {
    font: 500 15px/1.4 var(--font-reading);
  }
</style>
