import type { HighlightKind } from '../../../shared/entities'

const FALLBACK: HighlightKind = {
  id: '',
  createdAt: '',
  updatedAt: '',
  deletedAt: null,
  name: 'Highlight',
  icon: 'flag',
  color: '#cfcac0',
  hint: '',
  shortcut: null,
  position: 0,
  isRetired: false,
  isQuestion: false,
  showBadge: false
}

class Kinds {
  all = $state.raw<HighlightKind[]>([])
  /** The ones offered for new highlights. */
  readonly active = $derived(this.all.filter(({ isRetired }) => !isRetired))

  async connect(): Promise<void> {
    window.whylight.on('dataChanged', ({ tables }) => {
      if (tables.includes('highlight_kinds')) void this.load()
    })
    await this.load()
  }

  byId(id: string): HighlightKind {
    return this.all.find((kind) => kind.id === id) ?? FALLBACK
  }

  private async load(): Promise<void> {
    this.all = await window.whylight.highlights.kinds()
  }
}

export const kinds = new Kinds()
