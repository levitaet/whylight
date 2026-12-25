import type { Settings } from '../../../shared/settings'
import type { HttpClient } from '../http-client'
import type { MetadataSource } from '../metadata-source'
import { Arxiv } from './arxiv'
import { Crossref } from './crossref'
import { Dblp } from './dblp'
import { OpenAlex } from './openalex'
import { SemanticScholar } from './semantic-scholar'

/** Milliseconds between requests that each service asks for, or stays well clear of blocking. */
const INTERVALS: Record<string, number> = {
  'export.arxiv.org': 3000,
  'api.crossref.org': 200,
  'dblp.org': 1000,
  'api.openalex.org': 150,
  'api.semanticscholar.org': 1100
}

export const minIntervalOf = (host: string): number => INTERVALS[host] ?? 1000

/** The registry of metadata sources, most trusted first. */
export function createSources(http: HttpClient, settings: () => Settings): MetadataSource[] {
  return [
    new Crossref(http, () => settings().contactEmail),
    new Dblp(http),
    new OpenAlex(http, settings),
    new SemanticScholar(http),
    new Arxiv(http)
  ]
}
