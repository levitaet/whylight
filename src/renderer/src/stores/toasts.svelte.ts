export interface ToastAction {
  label: string
  run: () => void
}

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
  action?: ToastAction
}

const VISIBLE_MS = 6000

class Toasts {
  private nextId = 1
  items = $state<Toast[]>([])

  show(text: string, action?: ToastAction): void {
    this.add({ text, tone: 'info', action })
  }

  error(error: unknown): void {
    this.add({ text: error instanceof Error ? error.message : String(error), tone: 'error' })
  }

  dismiss(id: number): void {
    this.items = this.items.filter((toast) => toast.id !== id)
  }

  private add(toast: Omit<Toast, 'id'>): void {
    const id = this.nextId++
    this.items = [...this.items, { ...toast, id }]
    setTimeout(() => this.dismiss(id), VISIBLE_MS)
  }
}

export const toasts = new Toasts()
