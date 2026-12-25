// Prints the part of CHANGELOG.md about one version.
// Usage: node scripts/release-notes.mjs v0.1.0
import { readFileSync } from 'node:fs'

const version = process.argv[2]?.replace(/^v/, '')
const section = readFileSync('CHANGELOG.md', 'utf8')
  .split(/^## /m)
  .find((part) => version && part.startsWith(`${version} `))

if (!section) {
  console.error(`CHANGELOG.md has no section for "${process.argv[2] ?? ''}"`)
  process.exit(1)
}
console.log(section.slice(section.indexOf('\n')).trim())
