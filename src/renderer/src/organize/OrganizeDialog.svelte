<script lang="ts">
  import type { ReadingStatus } from '../../../shared/entities'
  import { READING_STATUS_LABELS } from '../../../shared/reading'
  import { plural } from '../../../shared/text'
  import type { Memberships } from '../../../shared/views'
  import Dialog from '../components/Dialog.svelte'
  import { run } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { flattenCollections } from './collection-tree'
  import MembershipList from './MembershipList.svelte'
  import { liveCollections, liveProjects, liveTags } from './queries'

  interface Props {
    paperIds: string[]
    onclose: () => void
  }
  const { paperIds, onclose }: Props = $props()

  const projects = liveProjects()
  const collections = liveCollections()
  const tags = liveTags()
  const memberships = new LiveQuery<Memberships>(
    () => window.whylight.organize.memberships($state.snapshot(paperIds)),
    ['project_papers', 'collection_papers', 'paper_tags'],
    { projects: {}, collections: {}, tags: {} }
  )
  const total = $derived(paperIds.length)

  const setProject = (projectId: string, isMember: boolean): unknown =>
    run('project.setPapers', { projectId, paperIds, isMember })
  const setCollection = (collectionId: string, isMember: boolean): unknown =>
    run('collection.setPapers', { collectionId, paperIds, isMember })
  const setTag = (name: string, isTagged: boolean): unknown =>
    run('tag.set', { name, target: 'paper', ids: paperIds, isTagged })

  async function createProject(name: string): Promise<void> {
    const project = await run('project.create', { name })
    if (project) setProject(project.id, true)
  }

  async function createCollection(name: string): Promise<void> {
    const collection = await run('collection.create', { name, parentId: null })
    if (collection) setCollection(collection.id, true)
  }

  const labelled = ({ id, name }: { id: string; name: string }): { id: string; label: string } => ({
    id,
    label: name
  })
</script>

<Dialog title="Organize {plural(total, 'paper')}" isWide {onclose}>
  <label class="status">
    Reading status
    <select
      onchange={(event) => {
        const { value } = event.currentTarget
        if (value)
          void run('paper.update', { ids: paperIds, patch: { status: value as ReadingStatus } })
      }}
    >
      <option value="">Leave as it is</option>
      {#each Object.entries(READING_STATUS_LABELS) as [value, label] (value)}
        <option {value}>{label}</option>
      {/each}
    </select>
  </label>
  <div class="lists">
    <MembershipList
      title="Projects"
      options={projects.value.filter(({ status }) => status === 'active').map(labelled)}
      counts={memberships.value.projects}
      {total}
      ontoggle={({ id }, isMember) => setProject(id, isMember)}
      oncreate={(name) => void createProject(name)}
    />
    <MembershipList
      title="Collections"
      options={flattenCollections(collections.value).map((node) => ({
        ...labelled(node),
        depth: node.depth
      }))}
      counts={memberships.value.collections}
      {total}
      ontoggle={({ id }, isMember) => setCollection(id, isMember)}
      oncreate={(name) => void createCollection(name)}
    />
    <MembershipList
      title="Tags"
      options={tags.value.map(labelled)}
      counts={memberships.value.tags}
      {total}
      ontoggle={({ label }, isMember) => setTag(label, isMember)}
      oncreate={(name) => setTag(name, true)}
    />
  </div>
  {#snippet actions()}<button class="button primary" onclick={onclose}>Done</button>{/snippet}
</Dialog>

<style>
  .status {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .lists {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
  }
</style>
