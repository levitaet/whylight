export interface PaperIds {
  doi: string | null
  arxivId: string | null
  arxivVersion: number | null
}

const DOI = /\b10\.\d{4,9}\/[^\s"<>{}|\\^`]+/gi
const ARXIV_LABELLED =
  /(?:arxiv\s*:\s*|arxiv\.org\/(?:abs|pdf)\/)(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v(\d+))?/i
const ARXIV_BARE = /^(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v(\d+))?$/i
const ARXIV_DOI = /^10\.48550\/arxiv\.(.+)$/i
const REFERENCES_HEADING = /\n\s*(?:\d+\.?\s*)?(?:references|bibliography|works cited)\s*\n/i

/** Trims what sentences and layouts glue to the end of a DOI. */
export function cleanDoi(raw: string): string {
  let doi = raw.replace(/[.,;:'"’”]+$/, '')
  // Keep balanced parentheses: 10.1016/0022-0000(85)90041-3 is a real DOI.
  while (doi.endsWith(')') && doi.split('(').length < doi.split(')').length) {
    doi = doi.slice(0, -1).replace(/[.,;:]+$/, '')
  }
  return doi.toLowerCase()
}

export function parseArxivId(text: string): Pick<PaperIds, 'arxivId' | 'arxivVersion'> | null {
  const match = ARXIV_LABELLED.exec(text) ?? ARXIV_BARE.exec(text.trim())
  if (!match) return null
  return {
    arxivId: match[1].toLowerCase(),
    arxivVersion: match[2] ? Number(match[2]) : null
  }
}

function idsIn(text: string): PaperIds {
  const arxiv = parseArxivId(text)
  const doi = text.match(DOI)?.map(cleanDoi)[0] ?? null
  // arXiv's own DOIs only repeat the arXiv id.
  const fromDoi = doi ? ARXIV_DOI.exec(doi) : null
  if (fromDoi) return { doi: null, ...(arxiv ?? parseArxivId(fromDoi[1]) ?? NO_ARXIV) }
  return { doi, ...(arxiv ?? NO_ARXIV) }
}

const NO_ARXIV = { arxivId: null, arxivVersion: null }

interface IdSources {
  /** Title, subject and other fields of the PDF's own metadata. */
  pdfInfo: string[]
  fileName: string
  /** Text of the first pages, in order. */
  pages: string[]
}

/** Finds the paper's own ids. Earlier places win, and reference lists are ignored. */
export function findPaperIds({ pdfInfo, fileName, pages }: IdSources): PaperIds {
  const [first = '', ...rest] = pages.map((page) => page.split(REFERENCES_HEADING)[0])
  const candidates = [
    idsIn(first.slice(0, 1500)),
    ...pdfInfo.map(idsIn),
    idsIn(fileName.replace(/\.pdf$/i, '')),
    idsIn(first),
    // Beyond page 1, a DOI is more likely someone else's. arXiv stamps only appear on page 1.
    { ...idsIn(rest.join('\n').slice(0, 2000)), ...NO_ARXIV }
  ]
  const arxiv = candidates.find(({ arxivId }) => arxivId)
  return {
    doi: candidates.find(({ doi }) => doi)?.doi ?? null,
    arxivId: arxiv?.arxivId ?? null,
    arxivVersion: arxiv?.arxivVersion ?? null
  }
}

/** Reads an id the user typed or pasted: a DOI, an arXiv id, or a URL with either. */
export function parseIdentifier(input: string): PaperIds | null {
  const ids = idsIn(input.trim())
  return ids.doi || ids.arxivId ? ids : null
}
