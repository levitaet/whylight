import type { Database } from 'better-sqlite3'
import type { Link, LinkType } from '../../../shared/entities'
import type { LinkView, PaperGraph } from '../../../shared/research'
import { decodeRows } from '../row-codec'
import { describeItems } from './items'

type NamedLink = Link & { name: string; inverseName: string }

export function listLinkTypes(db: Database): LinkType[] {
  return decodeRows(
    db.prepare('SELECT * FROM link_types WHERE deleted_at IS NULL ORDER BY position').all()
  )
}

/** Links of a paper and of the highlights in it, each read from this paper's side. */
export function listLinks(db: Database, paperId: string): LinkView[] {
  const links = linksOf(db, [paperId])
  const items = describeItems(db, endsOf(links))
  return links.flatMap(({ id, typeId, fromId, toId, note, name, inverseName }) => {
    const [from, to] = [items.get(fromId), items.get(toId)]
    if (!from || !to) return []
    const forward = { id, typeId, note, label: name, here: from, there: to }
    const backward = { id, typeId, note, label: inverseName, here: to, there: from }
    // A link inside one paper shows on both of its highlights.
    return [
      ...(from.paperId === paperId ? [forward] : []),
      ...(to.paperId === paperId ? [backward] : [])
    ]
  })
}

/** The papers of a project, and how they and their highlights are linked. */
export function getProjectGraph(db: Database, projectId: string): PaperGraph {
  const paperIds = db
    .prepare('SELECT paper_id FROM project_papers WHERE project_id = ? AND deleted_at IS NULL')
    .pluck()
    .all(projectId) as string[]
  const links = linksOf(db, paperIds)
  const items = describeItems(db, [...paperIds, ...endsOf(links)])
  const nodes = paperIds.flatMap((id) => {
    const paper = items.get(id)
    return paper ? [{ id, title: paper.label }] : []
  })
  const isShown = new Set(nodes.map(({ id }) => id))
  const edges = links.flatMap(({ id, fromId, toId, name }) => {
    const [from, to] = [items.get(fromId)?.paperId, items.get(toId)?.paperId]
    if (!from || !to || from === to || !isShown.has(from) || !isShown.has(to)) return []
    return [{ id, from, to, label: name }]
  })
  return { nodes, edges }
}

function linksOf(db: Database, paperIds: readonly string[]): NamedLink[] {
  return decodeRows(
    db
      .prepare(
        `WITH items AS (
           SELECT value AS id FROM json_each(@paperIds)
           UNION ALL
           SELECT id FROM highlights
           WHERE deleted_at IS NULL AND paper_id IN (SELECT value FROM json_each(@paperIds))
         )
         SELECT l.*, t.name, t.inverse_name FROM links l JOIN link_types t ON t.id = l.type_id
         WHERE l.deleted_at IS NULL
           AND (l.from_id IN (SELECT id FROM items) OR l.to_id IN (SELECT id FROM items))
         ORDER BY l.created_at`
      )
      .all({ paperIds: JSON.stringify(paperIds) })
  )
}

const endsOf = (links: readonly NamedLink[]): string[] =>
  links.flatMap(({ fromId, toId }) => [fromId, toId])
