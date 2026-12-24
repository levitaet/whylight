// Converts a Trello board export (JSON) into docs/BACKLOG.md.
// Keeps only what matters for development: list, card name, labels, description, checklists.
// Drops personal data (members, card e-mail addresses, avatars, actions).
//
// Usage: node scripts/trello-to-backlog.mjs [path/to/board.json] [path/to/BACKLOG.md]

import { readFileSync, writeFileSync } from 'node:fs'

const src = process.argv[2] ?? 'docs/board.json'
const out = process.argv[3] ?? 'docs/BACKLOG.md'

const board = JSON.parse(readFileSync(src, 'utf8'))
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- plain JS script, no type syntax
const byPos = (a, b) => a.pos - b.pos

const labelsById = new Map(board.labels.map((l) => [l.id, l.name]))
const checklistsById = new Map(board.checklists.map((c) => [c.id, c]))
const lists = board.lists.filter((l) => !l.closed).sort(byPos)
const cards = board.cards.filter((c) => !c.closed)

const lines = [
  '# Whylight backlog',
  '',
  `Generated from the Trello board export by \`scripts/trello-to-backlog.mjs\` on ${new Date().toISOString().slice(0, 10)}.`,
  'Do not edit by hand: change the board, export it again and re-run the script.',
  ''
]

for (const list of lists) {
  const listCards = cards.filter((c) => c.idList === list.id).sort(byPos)
  lines.push(`## ${list.name}`, '')
  if (listCards.length === 0) lines.push('_(empty)_', '')
  for (const card of listCards) {
    const labels = card.idLabels.map((id) => labelsById.get(id)).filter(Boolean)
    lines.push(`### ${card.name}`, '')
    if (labels.length) lines.push(`Labels: ${labels.join(', ')}`, '')
    if (card.desc?.trim()) lines.push(card.desc.trim(), '')
    const checklists = card.idChecklists
      .map((id) => checklistsById.get(id))
      .filter(Boolean)
      .sort(byPos)
    for (const cl of checklists) {
      lines.push(`**${cl.name}**`, '')
      for (const item of [...cl.checkItems].sort(byPos)) {
        lines.push(`- [${item.state === 'complete' ? 'x' : ' '}] ${item.name}`)
      }
      lines.push('')
    }
  }
}

writeFileSync(out, lines.join('\n'))
console.log(`Wrote ${out}: ${cards.length} cards in ${lists.length} lists.`)
