import { untrack } from 'svelte'

export interface Shortcut {
  /** Such as "Ctrl+Shift+F", "Alt+Left" or "1". */
  keys: string
  label: string
  group: string
  run: () => void
  /** Also works while typing in a text field. */
  whileTyping?: boolean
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

/** Every keyboard shortcut in the app. Views add theirs while they are open. */
class Shortcuts {
  private registered = $state.raw<Shortcut[]>([])

  readonly all = $derived(this.registered)

  /** Returns a function that removes them again, so it fits `$effect`. */
  register(shortcuts: Shortcut[]): () => void {
    // Untracked, or the effect that registers would depend on the list it changes.
    this.registered = [...untrack(() => this.registered), ...shortcuts]
    return () => {
      this.registered = this.registered.filter((shortcut) => !shortcuts.includes(shortcut))
    }
  }

  handle(event: KeyboardEvent): void {
    if (event.defaultPrevented) return
    const keys = keysOf(event)
    const typing = isTyping(event.target)
    // The most recently opened view wins.
    const match = this.registered.findLast(
      (shortcut) => shortcut.keys === keys && (!typing || shortcut.whileTyping)
    )
    if (!match) return
    event.preventDefault()
    match.run()
  }
}

export const shortcuts = new Shortcuts()
