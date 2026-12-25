const TYPES = { journal: 'JOUR', conference: 'CONF', book: 'BOOK', thesis: 'THES', preprint: 'GEN' }

/** RIS is one "TAG  - value" per line. Values can't hold line breaks. */
const line = (tag, value) => (value ? [`${tag}  - ${String(value).replace(/\s+/g, ' ')}`] : [])

function toRis(paper) {
  const [firstPage, lastPage] = (paper.pages ?? '').split(/\s*[-–]+\s*/)
  return [
    ...line('TY', TYPES[paper.paperType] ?? 'GEN'),
    ...line('TI', paper.title),
    ...paper.authors.flatMap((name) => line('AU', name)),
    ...line('PY', paper.year),
    ...line('T2', paper.venue),
    ...line('VL', paper.volume),
    ...line('IS', paper.issue),
    ...line('SP', firstPage),
    ...line('EP', lastPage),
    ...line('PB', paper.publisher),
    ...line('DO', paper.doi),
    ...line('UR', paper.url ?? (paper.arxivId && `https://arxiv.org/abs/${paper.arxivId}`)),
    ...line('AB', paper.abstract),
    ...paper.highlights.flatMap(({ reason }) => line('N1', reason)),
    'ER  - '
  ].join('\r\n')
}

export const exporters = {
  ris: (papers) => papers.map(toRis).join('\r\n\r\n') + '\r\n'
}
