interface ShortcutGroup {
  title: string
  /** By action. The first keys are the ones shown. */
  actions: Record<string, { label: string; keys: readonly [string, ...string[]] }>
}

/** Every fixed keyboard shortcut in the app. Kinds of highlight bring their own (Settings). */
export const SHORTCUTS = {
  everywhere: {
    title: 'Everywhere',
    actions: {
      search: { label: 'Search everything', keys: ['Ctrl+K'] },
      undo: { label: 'Undo', keys: ['Ctrl+Z'] },
      redo: { label: 'Redo', keys: ['Ctrl+Y', 'Ctrl+Shift+Z'] },
      back: { label: 'Back', keys: ['Alt+Left'] },
      forward: { label: 'Forward', keys: ['Alt+Right'] },
      help: { label: 'Keyboard shortcuts', keys: ['?'] }
    }
  },
  library: {
    title: 'Library',
    actions: {
      add: { label: 'Add papers', keys: ['Ctrl+O'] },
      filter: { label: 'Filter papers', keys: ['Ctrl+F'] },
      details: { label: 'Paper details', keys: ['I'] },
      organize: { label: 'Organize selected papers', keys: ['G'] },
      remove: { label: 'Delete selected papers', keys: ['Delete'] }
    }
  },
  reader: {
    title: 'Reading',
    actions: {
      find: { label: 'Find in paper', keys: ['Ctrl+F'] },
      focus: { label: 'Focus mode', keys: ['F'] },
      outline: { label: 'Contents', keys: ['O'] },
      panel: { label: 'Highlights panel', keys: ['H'] },
      area: { label: 'Highlight an area', keys: ['A'] },
      next: { label: 'Next highlight', keys: ['J'] },
      previous: { label: 'Previous highlight', keys: ['K'] },
      remove: { label: 'Delete highlight', keys: ['Delete'] },
      zoomIn: { label: 'Zoom in', keys: ['Ctrl+=', 'Ctrl++'] },
      zoomOut: { label: 'Zoom out', keys: ['Ctrl+-'] },
      fitWidth: { label: 'Fit width', keys: ['Ctrl+0'] },
      escape: { label: 'Cancel or close', keys: ['Esc'] }
    }
  },
  notes: {
    title: 'Handwritten notes',
    actions: {
      cut: { label: 'Cut out a piece', keys: ['A'] },
      zoomIn: { label: 'Zoom in', keys: ['Ctrl+=', 'Ctrl++'] },
      zoomOut: { label: 'Zoom out', keys: ['Ctrl+-'] },
      fitWidth: { label: 'Fit width', keys: ['Ctrl+0'] },
      escape: { label: 'Cancel', keys: ['Esc'] }
    }
  },
  search: {
    title: 'Search',
    actions: {
      edit: { label: 'Change the search', keys: ['Ctrl+F'] },
      random: { label: 'Random highlight', keys: ['R'] }
    }
  }
} as const satisfies Record<string, ShortcutGroup>

export type ShortcutGroupName = keyof typeof SHORTCUTS

/** What each shortcut of a group does. */
export type ShortcutActions<G extends ShortcutGroupName> = Record<
  keyof (typeof SHORTCUTS)[G]['actions'],
  () => void
>

export const shortcutGroups: ShortcutGroup[] = Object.values(SHORTCUTS)
