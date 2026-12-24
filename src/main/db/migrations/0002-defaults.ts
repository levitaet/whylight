import type { Migration } from './migration'

// Ids are fixed, so a kind means the same thing in every library and backups can be merged.
const HIGHLIGHT_KINDS = [
  ['kind-key-claim', 'Key claim', 'key', '#f2c94c', 'What this establishes'],
  ['kind-definition', 'Definition', 'book', '#6fb7e9', 'How it compares with other papers'],
  ['kind-method', 'Method', 'wrench', '#8fd19e', 'Where you could use it'],
  ['kind-result', 'Result', 'chart', '#5fc9c0', 'What depends on it'],
  ['kind-limitation', 'Limitation', 'warning', '#f2a25c', 'What it rules out'],
  ['kind-question', 'Question', 'question', '#c39bea', 'What is unclear'],
  ['kind-disagree', 'Disagree', 'cross', '#f08a8a', 'Your objection'],
  ['kind-idea', 'Idea', 'bulb', '#f5a3cf', 'What you could do with it'],
  ['kind-cite-worthy', 'Cite-worthy', 'quote', '#b3bccb', "What you'd cite it for"]
] as const

const LINK_TYPES = [
  ['link-extends', 'extends', 'is extended by'],
  ['link-contradicts', 'contradicts', 'is contradicted by'],
  ['link-supports', 'supports', 'is supported by'],
  ['link-uses-method', 'uses method of', 'provides method for'],
  ['link-answers', 'answers', 'is answered by'],
  ['link-same-idea', 'same idea as', 'same idea as'],
  ['link-cites', 'cites', 'is cited by']
] as const

const DEFAULT_REPORT = `# {{title}}

{{reference}}

## Summary

{{summary}}

## Key claims and results

{{kind:Key claim}}

{{kind:Result}}

## Definitions and methods

{{kind:Definition}}

{{kind:Method}}

## Limitations and disagreements

{{kind:Limitation}}

{{kind:Disagree}}

## Questions

{{kind:Question}}

## Ideas

{{kind:Idea}}

## Worth citing

{{kind:Cite-worthy}}

## Extra notes

{{notes}}

## My analysis

`

export const defaults: Migration = {
  version: 2,
  name: 'defaults',
  up: (db) => {
    // A fixed date, so untouched defaults are identical in every library.
    const at = '2026-01-01T00:00:00.000Z'
    const kind = db.prepare(
      `INSERT INTO highlight_kinds
         (id, name, icon, color, hint, shortcut, position, is_question, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    HIGHLIGHT_KINDS.forEach(([id, name, icon, color, hint], index) => {
      const isQuestion = id === 'kind-question' ? 1 : 0
      kind.run(id, name, icon, color, hint, String(index + 1), index, isQuestion, at, at)
    })

    const linkType = db.prepare(
      `INSERT INTO link_types (id, name, inverse_name, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    LINK_TYPES.forEach(([id, name, inverse], index) =>
      linkType.run(id, name, inverse, index, at, at)
    )

    db.prepare(
      `INSERT INTO report_templates (id, name, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`
    ).run('template-paper-report', 'Paper report', DEFAULT_REPORT, at, at)
  }
}
