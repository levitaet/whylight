import type { Passage, SearchQuery } from '../../../shared/search'
import type { ItemReference } from '../../../shared/views'

export type Route =
  | { name: 'library'; collectionId?: string }
  | { name: 'reader'; paperId: string; highlightId?: string; passage?: Passage }
  | { name: 'paper'; paperId: string }
  | { name: 'person'; personId: string }
  | { name: 'venue'; venueId: string }
  | { name: 'search'; query?: SearchQuery }
  | { name: 'projects' }
  | { name: 'project'; projectId: string }
  | { name: 'comparisons' }
  | { name: 'comparison'; matrixId: string }
  | { name: 'notes'; fileId: string; clipId?: string; passage?: Passage }
  | { name: 'trash' }
  | { name: 'settings' }

export type RouteName = Route['name']

/** Where a paper or highlight is shown. */
export const routeTo = ({ type, id, paperId }: ItemReference): Route =>
  type === 'paper' ? { name: 'paper', paperId } : { name: 'reader', paperId, highlightId: id }

interface Visit {
  route: Route
  /** What the view wants back when the user returns here, such as its scroll position. Not reactive. */
  memory: Record<string, unknown>
}

/** Back and Forward for the whole app. */
class Navigation {
  private visits = $state.raw<Visit[]>([{ route: { name: 'library' }, memory: {} }])
  private index = $state(0)

  readonly route = $derived(this.visits[this.index].route)
  readonly canGoBack = $derived(this.index > 0)
  readonly canGoForward = $derived(this.index < this.visits.length - 1)

  go(route: Route): void {
    this.visits = [...this.visits.slice(0, this.index + 1), { route, memory: {} }]
    this.index = this.visits.length - 1
  }

  back(): void {
    if (this.canGoBack) this.index -= 1
  }

  forward(): void {
    if (this.canGoForward) this.index += 1
  }

  /** Changes the current route in place, without adding a step to Back. */
  replace(route: Route): void {
    this.visits = this.visits.with(this.index, { ...this.visits[this.index], route })
  }

  remember(key: string, value: unknown): void {
    this.visits[this.index].memory[key] = value
  }

  recall<T>(key: string, fallback: T): T {
    return (this.visits[this.index].memory[key] as T | undefined) ?? fallback
  }
}

export const navigation = new Navigation()
