<script lang="ts">
  import type { MatrixSource, SavedSearch } from '../../../shared/entities'
  import { flattenCollections } from '../organize/collection-tree'
  import { liveCollections, liveProjects } from '../organize/queries'
  import { LiveQuery } from '../stores/live-query.svelte'

  interface Props {
    source: MatrixSource
    onchange: (source: MatrixSource) => void
  }
  const { source, onchange }: Props = $props()

  const projects = liveProjects()
  const collections = liveCollections()
  const searches = new LiveQuery<SavedSearch[]>(
    () => window.whylight.search.saved(),
    ['saved_searches'],
    []
  )
  const groups = $derived([
    { label: 'Projects', type: 'project' as const, items: projects.value },
    {
      label: 'Collections',
      type: 'collection' as const,
      items: flattenCollections(collections.value).map(({ id, name, depth }) => ({
        id,
        name: `${'\u2003'.repeat(depth)}${name}`
      }))
    },
    { label: 'Saved searches', type: 'search' as const, items: searches.value }
  ])

  const encode = (value: MatrixSource): string =>
    value.type === 'all' ? 'all' : `${value.type} ${value.id}`

  function choose(value: string): void {
    const [type, id] = value.split(' ')
    if (type === 'project' || type === 'collection' || type === 'search') onchange({ type, id })
    else onchange({ type: 'all' })
  }
</script>

<select
  aria-label="Papers"
  value={encode(source)}
  onchange={({ currentTarget }) => choose(currentTarget.value)}
>
  <option value="all">All papers</option>
  {#each groups.filter(({ items }) => items.length > 0) as { label, type, items } (type)}
    <optgroup {label}>
      {#each items as { id, name } (id)}<option value={encode({ type, id })}>{name}</option>{/each}
    </optgroup>
  {/each}
</select>
