import { SHORTCUTS, type ShortcutActions, type ShortcutGroupName } from './shortcut-catalog'

interface Shortcut {
  /** Such as "Ctrl+Shift+F", "Alt+Left" or "1". */
  keys: string
  run: () => void
}

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Escape: 'Esc',
  ' ': 'Space'
}

export function keysOf(event: KeyboardEvent): string {
  const key = KEY_NAMES[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)
  // Symbols such as "?" already imply Shift.
  const shift = event.shiftKey && (event.key.length > 1 || /[a-z]/i.test(event.key))
  return [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', shift && 'Shift', key]
    .filter(Boolean)
    .join('+')
}

export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input:not([type=checkbox]), textarea, select'))
  )
}

/** The shortcuts that work right now. Views add theirs while they are open. */
class Shortcuts {
  private registered: Shortcut[] = []

  /** Gives a group from the catalog its actions. Returns a function that removes them again. */
  bind<G extends ShortcutGroupName>(group: G, actions: ShortcutActions<G>): () => void {
    const entries = Object.entries<{ keys: readonly string[] }>(SHORTCUTS[group].actions)
    return this.register(
      entries.flatMap(([action, { keys }]) =>
        keys.map((key) => ({
          keys: key,
          run: () => actions[action as keyof ShortcutActions<G>]()
        }))
      )
    )
  }

  /** For shortcuts that the user defines. */
  register(shortcuts: Shortcut[]): () => void {
    this.registered = [...this.registered, ...shortcuts]
    return () => {
      this.registered = this.registered.filter((shortcut) => !shortcuts.includes(shortcut))
    }
  }

  handle(event: KeyboardEvent): void {
    if (event.defaultPrevented || isTyping(event.target)) return
    const keys = keysOf(event)
    // The most recently opened view wins.
    const match = this.registered.findLast((shortcut) => shortcut.keys === keys)
    if (!match) return
    event.preventDefault()
    match.run()
  }
}

export const shortcuts = new Shortcuts()
