import type { CustomField } from '../../../shared/entities'
import type { CollectionSummary, ProjectSummary, TagSummary } from '../../../shared/views'
import { LiveQuery } from '../stores/live-query.svelte'

/** Lists several pages need. Call these while a component initializes. */

export const liveProjects = (): LiveQuery<ProjectSummary[]> =>
  new LiveQuery(
    () => window.whylight.organize.projects(),
    ['projects', 'project_papers', 'papers', 'highlights'],
    []
  )

export const liveCollections = (): LiveQuery<CollectionSummary[]> =>
  new LiveQuery(
    () => window.whylight.organize.collections(),
    ['collections', 'collection_papers', 'papers'],
    []
  )

export const liveTags = (): LiveQuery<TagSummary[]> =>
  new LiveQuery(
    () => window.whylight.organize.tags(),
    ['tags', 'paper_tags', 'highlight_tags', 'papers', 'highlights'],
    []
  )

export const liveFields = (): LiveQuery<CustomField[]> =>
  new LiveQuery(() => window.whylight.organize.fields(), ['custom_fields'], [])
