import type { CollectionSummary } from '../../../shared/views'

export interface CollectionNode {
  id: string
  name: string
  parentId: string | null
  /** 0 at the top. */
  depth: number
  /** Papers in it and in the collections inside. */
  paperIds: Set<string>
}

/** The collections in the order a tree shows them. */
export function flattenCollections(collections: readonly CollectionSummary[]): CollectionNode[] {
  const childrenOf = Map.groupBy(collections, ({ parentId }) => parentId)
  const visit = (parentId: string | null, depth: number): CollectionNode[] =>
    (childrenOf.get(parentId) ?? []).flatMap(({ id, name, paperIds }) => {
      const inside = visit(id, depth + 1)
      const all = new Set(paperIds)
      for (const node of inside) for (const paperId of node.paperIds) all.add(paperId)
      return [{ id, name, parentId, depth, paperIds: all }, ...inside]
    })
  return visit(null, 0)
}

/** Where a collection can move to: anywhere but itself and what is inside it. */
export function possibleParents(
  nodes: readonly CollectionNode[],
  collectionId: string
): CollectionNode[] {
  const from = nodes.findIndex(({ id }) => id === collectionId)
  if (from < 0) return [...nodes]
  const after = nodes.findIndex(({ depth }, index) => index > from && depth <= nodes[from].depth)
  return nodes.filter((_, index) => index < from || (after >= 0 && index >= after))
}
