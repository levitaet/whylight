import type { LinkType, Matrix, ReportTemplate } from '../../../shared/entities'
import type { ClipView, LinkView } from '../../../shared/research'
import { LiveQuery } from '../stores/live-query.svelte'

/** Research data several components need. Call these while a component initializes. */

export const liveLinks = (paperId: () => string): LiveQuery<LinkView[]> =>
  new LiveQuery(
    () => window.whylight.research.links(paperId()),
    ['links', 'link_types', 'papers', 'highlights'],
    []
  )

export const liveLinkTypes = (): LiveQuery<LinkType[]> =>
  new LiveQuery(() => window.whylight.research.linkTypes(), ['link_types'], [])

export const liveMatrices = (): LiveQuery<Matrix[]> =>
  new LiveQuery(() => window.whylight.research.matrices(), ['matrices'], [])

export const liveTemplates = (): LiveQuery<ReportTemplate[]> =>
  new LiveQuery(() => window.whylight.research.templates(), ['report_templates'], [])

export const liveClips = (paperId: () => string): LiveQuery<ClipView[]> =>
  new LiveQuery(
    () => window.whylight.research.clips(paperId()),
    ['clips', 'clip_placements', 'files', 'highlights'],
    []
  )
