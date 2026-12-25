import type { Database } from 'better-sqlite3'
import type { Facet, FacetValue, SearchFilters } from '../../shared/search'
import { FACETS, type FacetDefinition } from './facets'

/** Something that can be a result: a highlight, or a paper by itself. */
export interface Item {
  paperId: string
  /** Null for the paper itself. */
  highlightId: string | null
}

interface LoadedFacet {
  definition: FacetDefinition
  selected: string[]
  valuesOf: Map<string, string[]>
}

/** Applies the chosen filters and counts what every other choice would give. */
export class FacetFilter {
  private readonly facets: LoadedFacet[]

  constructor(
    private readonly db: Database,
    filters: SearchFilters
  ) {
    this.facets = FACETS.map((definition) => ({
      definition,
      selected: filters[definition.id] ?? [],
      valuesOf: loadValues(db, definition)
    }))
  }

  matching<T extends Item>(items: readonly T[]): T[] {
    return items.filter((item) => this.failing(item).length === 0)
  }

  count(items: readonly Item[]): Facet[] {
    const papers = new Map(
      this.facets.map((facet) => [facet, new Map<string, Set<string>>()] as const)
    )
    for (const item of items) {
      const failing = this.failing(item)
      if (failing.length > 1) continue
      for (const facet of this.facets) {
        // Choosing another year replaces nothing: it adds papers the year filter hides now.
        const wouldShow =
          failing.length === 0 || (failing[0] === facet && facet.definition.isExclusive)
        if (!wouldShow) continue
        for (const value of valuesOf(facet, item)) add(papers.get(facet)!, value, item.paperId)
      }
    }
    return [...papers].map(([facet, papersOf]) => this.describe(facet, papersOf))
  }

  private failing(item: Item): LoadedFacet[] {
    return this.facets.filter((facet) => !accepts(facet, item))
  }

  private describe(
    { definition, selected }: LoadedFacet,
    papersOf: Map<string, Set<string>>
  ): Facet {
    const labelOf = loadLabels(this.db, definition)
    // A chosen value stays visible even when nothing has it, or it couldn't be taken off again.
    const values = [...new Set([...papersOf.keys(), ...selected])].map((value) => ({
      value,
      label: labelOf(value),
      count: papersOf.get(value)?.size ?? 0,
      isSelected: selected.includes(value)
    }))
    return {
      id: definition.id,
      label: definition.label,
      values: values.toSorted(COMPARE[definition.order])
    }
  }
}

const byLabel = (a: FacetValue, b: FacetValue): number =>
  a.label.localeCompare(b.label, undefined, { numeric: true })

const COMPARE: Record<FacetDefinition['order'], (a: FacetValue, b: FacetValue) => number> = {
  count: (a, b) => b.count - a.count || byLabel(a, b),
  newest: (a, b) => byLabel(b, a),
  label: byLabel
}

/** A highlight also has the values of its paper. */
function valuesOf({ valuesOf }: LoadedFacet, { paperId, highlightId }: Item): string[] {
  const ofPaper = valuesOf.get(paperId) ?? []
  const ofHighlight = highlightId === null ? undefined : valuesOf.get(highlightId)
  return ofHighlight ? [...ofPaper, ...ofHighlight] : ofPaper
}

function accepts(facet: LoadedFacet, item: Item): boolean {
  if (facet.selected.length === 0) return true
  const values = valuesOf(facet, item)
  const has = (value: string): boolean => values.includes(value)
  return facet.definition.isExclusive ? facet.selected.some(has) : facet.selected.every(has)
}

function loadValues(db: Database, { members }: FacetDefinition): Map<string, string[]> {
  const rows = db.prepare(members).raw().all() as [string, string | number][]
  const values = new Map<string, string[]>()
  for (const [owner, value] of rows) {
    const existing = values.get(owner)
    if (existing) existing.push(String(value))
    else values.set(owner, [String(value)])
  }
  return values
}

function loadLabels(db: Database, { labels }: FacetDefinition): (value: string) => string {
  if (typeof labels === 'function') return labels
  const known = new Map(db.prepare(labels).raw().all() as [string, string][])
  return (value) => known.get(value) ?? 'No longer exists'
}

function add(groups: Map<string, Set<string>>, key: string, value: string): void {
  const group = groups.get(key)
  if (group) group.add(value)
  else groups.set(key, new Set([value]))
}
