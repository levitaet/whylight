<script lang="ts">
  import type { Memberships } from '../../../shared/views'
  import { flattenCollections } from '../organize/collection-tree'
  import OrganizeDialog from '../organize/OrganizeDialog.svelte'
  import { liveCollections, liveProjects, liveTags } from '../organize/queries'
  import TagInput from '../organize/TagInput.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'

  const { paperId }: { paperId: string } = $props()

  const projects = liveProjects()
  const collections = liveCollections()
  const tags = liveTags()
  const memberships = new LiveQuery<Memberships>(
    () => window.whylight.organize.memberships([paperId]),
    ['project_papers', 'collection_papers', 'paper_tags'],
    { projects: {}, collections: {}, tags: {} }
  )
  let isOrganizing = $state(false)

  const groups = $derived([
    ...projects.value
      .filter(({ id }) => memberships.value.projects[id])
      .map(({ id, name }) => ({
        id,
        name,
        go: () => navigation.go({ name: 'project', projectId: id })
      })),
    ...flattenCollections(collections.value)
      .filter(({ id }) => memberships.value.collections[id])
      .map(({ id, name }) => ({
        id,
        name,
        go: () => navigation.go({ name: 'library', collectionId: id })
      }))
  ])
</script>

<div class="groups">
  {#each groups as { id, name, go } (id)}
    <button class="group" onclick={go}>{name}</button>
  {/each}
  <button class="link-button" onclick={() => (isOrganizing = true)}>Organize</button>
</div>
<TagInput
  target="paper"
  id={paperId}
  tags={tags.value.filter(({ id }) => memberships.value.tags[id]).map(({ name }) => name)}
/>

{#if isOrganizing}
  <OrganizeDialog paperIds={[paperId]} onclose={() => (isOrganizing = false)} />
{/if}

<style>
  .groups {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .group {
    padding: 2px 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-small);
    background: var(--surface);
    cursor: pointer;
  }
  .group:hover {
    background: var(--surface-hover);
  }
</style>
