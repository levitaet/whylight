<script lang="ts">
  import { plural } from '../../../shared/text'
  import type { ProjectSummary } from '../../../shared/views'
  import EmptyState from '../components/EmptyState.svelte'
  import { formatDate } from '../format'
  import { liveProjects } from '../organize/queries'
  import { run } from '../stores/history.svelte'
  import { navigation } from '../stores/navigation.svelte'

  const projects = liveProjects()
  let name = $state('')
  const active = $derived(projects.value.filter(({ status }) => status === 'active'))
  const archived = $derived(projects.value.filter(({ status }) => status === 'archived'))

  async function create(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    if (!name.trim()) return
    const project = await run('project.create', { name })
    name = ''
    if (project) navigation.go({ name: 'project', projectId: project.id })
  }

  const facts = ({ paperCount, openQuestions, deadline }: ProjectSummary): string =>
    [
      plural(paperCount, 'paper'),
      openQuestions > 0 && plural(openQuestions, 'open question'),
      deadline && `due ${formatDate(deadline)}`
    ]
      .filter(Boolean)
      .join(' · ')
</script>

{#snippet list(items: ProjectSummary[])}
  <ul>
    {#each items as project (project.id)}
      <li>
        <button onclick={() => navigation.go({ name: 'project', projectId: project.id })}>
          <span class="name">{project.name}</span>
          {#if project.description}<span>{project.description}</span>{/if}
          <span class="muted">{facts(project)}</span>
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

<div class="view">
  <header class="view-header">
    <h1>Projects</h1>
    <form onsubmit={(event) => void create(event)}>
      <input type="text" aria-label="New project" placeholder="New project" bind:value={name} />
      <button class="button primary" disabled={!name.trim()}>Create</button>
    </form>
  </header>
  {@render list(active)}
  {#if archived.length > 0}
    <details>
      <summary>Archived ({archived.length})</summary>
      {@render list(archived)}
    </details>
  {/if}
  {#if projects.loaded && projects.value.length === 0}
    <EmptyState title="One project per piece of research">
      <p>A project gathers its papers, their highlights and the questions still open.</p>
    </EmptyState>
  {/if}
</div>

<style>
  form {
    display: flex;
    gap: 8px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li button {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 12px 8px;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  li button:hover {
    background: var(--surface-sunken);
  }
  .name {
    font: 600 16px/1.4 var(--font-reading);
  }
  details {
    margin-top: 24px;
  }
  summary {
    cursor: pointer;
    color: var(--text-muted);
  }
</style>
