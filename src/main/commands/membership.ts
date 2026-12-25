import type { UserTable } from '../../shared/entities'
import type { CommandContext } from './command'

/** Tables that only say "this belongs to that", with the columns of both sides. */
const JOINS = {
  project_papers: { group: 'projectId', member: 'paperId' },
  collection_papers: { group: 'collectionId', member: 'paperId' },
  paper_tags: { group: 'tagId', member: 'paperId' },
  highlight_tags: { group: 'tagId', member: 'highlightId' }
} as const satisfies Partial<Record<UserTable, { group: string; member: string }>>

type JoinTable = keyof typeof JOINS

const columnOf = (field: string): string => field.replace(/Id$/, '_id')

/** Adds or removes many members at once. Ones that are already right are left alone. */
export function setMembers(
  { rows, db }: CommandContext,
  table: JoinTable,
  groupId: string,
  memberIds: readonly string[],
  isMember: boolean
): void {
  const { group, member } = JOINS[table]
  const existing = db
    .prepare(
      `SELECT id FROM ${table}
       WHERE ${columnOf(group)} = ? AND ${columnOf(member)} = ? AND deleted_at IS NULL`
    )
    .pluck()
  for (const memberId of new Set(memberIds)) {
    const id = existing.get(groupId, memberId) as string | undefined
    if (isMember && !id) rows.insert(table, { [group]: groupId, [member]: memberId })
    if (!isMember && id) rows.remove(table, id)
  }
}
