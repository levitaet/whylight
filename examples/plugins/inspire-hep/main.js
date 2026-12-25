const API = 'https://inspirehep.net/api'
const FIELDS =
  'titles,authors.full_name,authors.affiliations,abstracts,dois,arxiv_eprints,publication_info,citation_count,preprint_date'

const first = (list) => list?.[0] ?? {}
/** Reprints and errata are listed too, sometimes before the paper itself. */
const original = (list) => list?.find(({ material }) => material === 'publication') ?? first(list)
/** Some titles are only LaTeX, but often there is a plain one as well. */
const plain = (titles) => titles?.find(({ title }) => !title.includes('$')) ?? first(titles)

function toRecord({ id, metadata }) {
  const published = original(metadata.publication_info)
  const pages = [published.page_start, published.page_end].filter(Boolean).join('-')
  return {
    id,
    title: plain(metadata.titles).title,
    subtitle: plain(metadata.titles).subtitle,
    abstract: first(metadata.abstracts).value,
    doi: original(metadata.dois).value,
    arxivId: first(metadata.arxiv_eprints).value,
    year: published.year ?? Number(metadata.preprint_date?.slice(0, 4)),
    volume: published.journal_volume,
    issue: published.journal_issue,
    pages: pages || published.artid,
    citationCount: metadata.citation_count,
    // Collaborations can have thousands of authors.
    authors: (metadata.authors ?? []).slice(0, 100).map((author) => ({
      name: author.full_name,
      affiliation: first(author.affiliations).value
    })),
    venue: { name: published.journal_title, type: 'journal' }
  }
}

export const metadataSource = {
  async lookup({ doi, arxivId }) {
    const paths = [doi && `doi/${encodeURIComponent(doi)}`, arxivId && `arxiv/${arxivId}`]
    for (const path of paths.filter(Boolean)) {
      const answer = await fetchText(`${API}/${path}?fields=${FIELDS}`)
      if (answer !== null) return toRecord(JSON.parse(answer))
    }
    return null
  },

  async search(title) {
    const query = encodeURIComponent(`t "${title.replaceAll('"', ' ')}"`)
    const answer = await fetchText(`${API}/literature?size=5&q=${query}&fields=${FIELDS}`)
    return answer === null ? [] : JSON.parse(answer).hits.hits.map(toRecord)
  }
}
