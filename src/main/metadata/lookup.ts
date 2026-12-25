import type { PaperIds } from '../../shared/identifiers'
import type { MetadataCandidate, SourceId, SourceRecord } from '../../shared/metadata'
import { SourceUnavailableError } from './http-client'
import type { FetchedRecord, MetadataSource } from './metadata-source'
import { nameKey } from './names'
import {
  isAnyAuthorIn,
  isTitleIn,
  PLAUSIBLE_TITLE,
  RELATED_TITLE,
  SAME_TITLE,
  titleScore
} from './title-match'

export interface Answers {
  records: FetchedRecord[]
  /** Sources that didn't answer. */
  unavailable: SourceId[]
}

export interface ScoredRecord extends FetchedRecord {
  score: number
}

/** Asks every source at once. One that fails doesn't hold back the others. */
async function askAll(
  sources: readonly MetadataSource[],
  ask: (source: MetadataSource) => Promise<FetchedRecord[]>
): Promise<Answers> {
  const unavailable: SourceId[] = []
  const answers = await Promise.all(
    sources.map(async (source) => {
      try {
        return await ask(source)
      } catch (error) {
        unavailable.push(source.id)
        if (!(error instanceof SourceUnavailableError)) {
          console.error(`${source.id} sent something unexpected`, error)
        }
        return []
      }
    })
  )
  return { records: answers.flat(), unavailable }
}

/** Looks up ids everywhere, then again with ids the first answers added, such as a preprint's DOI. */
export async function lookUpIds(
  sources: readonly MetadataSource[],
  ids: PaperIds
): Promise<Answers> {
  const lookUp = (some: readonly MetadataSource[], by: PaperIds): Promise<Answers> =>
    askAll(some, async (source) => {
      const found = await source.lookup(by)
      return found ? [found] : []
    })

  const first = await lookUp(sources, ids)
  const values = first.records.map(({ record }) => record.values)
  const allIds: PaperIds = {
    doi: ids.doi ?? values.find(({ doi }) => doi)?.doi ?? null,
    arxivId: ids.arxivId ?? values.find(({ arxivId }) => arxivId)?.arxivId ?? null,
    arxivVersion: ids.arxivVersion
  }
  if (allIds.doi === ids.doi && allIds.arxivId === ids.arxivId) return first

  const answered = new Set([
    ...first.records.map(({ record }) => record.source),
    ...first.unavailable
  ])
  const second = await lookUp(
    sources.filter(({ id }) => !answered.has(id)),
    allIds
  )
  return {
    records: [...first.records, ...second.records],
    unavailable: [...first.unavailable, ...second.unavailable]
  }
}

export async function searchTitle(
  sources: readonly MetadataSource[],
  title: string
): Promise<{ candidates: ScoredRecord[]; unavailable: SourceId[] }> {
  const search = async (some: readonly MetadataSource[]): Promise<Answers> =>
    askAll(some, (source) => source.search(title))

  const fast = await search(sources.filter(({ isSlow }) => !isSlow))
  const candidates = ranked(title, fast.records)
  if (candidates[0]?.score >= SAME_TITLE) return { candidates, unavailable: fast.unavailable }

  const slow = await search(sources.filter(({ isSlow }) => isSlow))
  return {
    candidates: ranked(title, [...fast.records, ...slow.records]),
    unavailable: [...fast.unavailable, ...slow.unavailable]
  }
}

function ranked(title: string, records: readonly FetchedRecord[]): ScoredRecord[] {
  const scored = records
    .filter(({ record }) => record.values.title)
    .map((found) => ({ ...found, score: titleScore(title, found.record.values.title!) }))
    // Sorting is stable, so equal scores stay in the order of the sources.
    .filter(({ score }) => score >= PLAUSIBLE_TITLE)
    .toSorted((a, b) => b.score - a.score)
  return withoutRepeats(scored)
}

/** The same work found by several sources is offered once. */
export function withoutRepeats(candidates: readonly ScoredRecord[]): ScoredRecord[] {
  const seen = new Set<string>()
  return candidates.filter(({ record: { values } }) => {
    const keys = [
      values.doi && `doi:${values.doi}`,
      values.arxivId && `arxiv:${values.arxivId}`,
      `title:${values.title!.toLowerCase()} ${values.year}`
    ].filter((key) => typeof key === 'string')
    const isRepeat = keys.some((key) => seen.has(key))
    for (const key of keys) seen.add(key)
    return !isRepeat
  })
}

/**
 * Ids can be wrong: a DOI on page 1 may belong to a cited paper. A record counts as this paper when
 * its title is printed on the first page. Scans have no text to check, so their ids are trusted.
 */
export function recordsOfThisPaper(
  records: readonly FetchedRecord[],
  firstPage: string
): FetchedRecord[] {
  const titled = records.filter(({ record }) => record.values.title)
  if (firstPage.trim() === '') return titled
  const confirmed = titled.find(({ record }) => isTitleIn(record.values.title!, firstPage))
  if (!confirmed) return []
  const title = confirmed.record.values.title!
  return titled.filter(({ record }) => titleScore(title, record.values.title!) >= RELATED_TITLE)
}

/** Whether a search result is the published version of a preprint: same title and same people. */
export function isPublicationOf(
  preprint: SourceRecord,
  { record, score }: MetadataCandidate
): boolean {
  const familyNames = ({ authors }: SourceRecord): string[] =>
    authors.map(({ name, familyName }) => nameKey(familyName ?? name))
  const [printed, found] = [familyNames(preprint), new Set(familyNames(record))]
  const shared = printed.filter((name) => found.has(name)).length
  return (
    Boolean(record.values.doi) &&
    score >= SAME_TITLE &&
    printed.length > 0 &&
    shared / printed.length >= 0.8 &&
    (record.values.year ?? 0) >= (preprint.values.year ?? 0)
  )
}

/** Accepting a match without asking needs the same title and an author on the first page. */
export function isSafeMatch({ record, score }: MetadataCandidate, firstPage: string): boolean {
  return score >= SAME_TITLE && isAnyAuthorIn(record.authors, firstPage)
}
