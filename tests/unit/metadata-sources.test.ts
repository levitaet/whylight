import { readFileSync } from 'node:fs'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import {
  PoliteHttpClient,
  SourceUnavailableError,
  type HttpClient
} from '../../src/main/metadata/http-client'
import { author, plainText, publisherIds, venue } from '../../src/main/metadata/normalize'
import { Grobid } from '../../src/main/metadata/grobid'
import { Arxiv } from '../../src/main/metadata/sources/arxiv'
import { Crossref } from '../../src/main/metadata/sources/crossref'
import { Dblp } from '../../src/main/metadata/sources/dblp'
import { OpenAlex } from '../../src/main/metadata/sources/openalex'
import { SemanticScholar } from '../../src/main/metadata/sources/semantic-scholar'
import { fixture } from '../helpers/pdf'

const DOI = '10.1109/cvpr.2016.90'
const IDS = { doi: DOI, arxivId: '1512.03385', arxivVersion: null }
const NO_IDS = { doi: null, arxivId: null, arxivVersion: null }
const TITLE = 'Deep Residual Learning for Image Recognition'
const AUTHORS = ['Kaiming He', 'Xiangyu Zhang', 'Shaoqing Ren', 'Jian Sun']

/** Answers every request with one recorded response and remembers what was asked. */
function recorded(answer: string | null): HttpClient & { urls: URL[] } {
  const urls: URL[] = []
  const get = async (url: string): Promise<string | null> => {
    urls.push(new URL(url))
    return answer
  }
  return { urls, get, post: get }
}

const recording = (name: string): string => readFileSync(fixture(`metadata/${name}`), 'utf8')
const anonymous = { contactEmail: null, openAlexKey: null }

describe('sources read their recorded answers', () => {
  it('Crossref', async () => {
    const http = recorded(recording('crossref.json'))
    const found = await new Crossref(http, () => 'reader@example.org').lookup(IDS)
    expect(found?.record).toMatchObject({
      externalId: DOI,
      values: { title: TITLE, year: 2016, publishedOn: '2016-06', pages: '770-778', doi: DOI },
      venue: {
        name: 'IEEE Conference on Computer Vision and Pattern Recognition',
        abbreviation: 'CVPR',
        type: 'conference'
      }
    })
    expect(found?.record.authors.map(({ name }) => name)).toEqual(AUTHORS)
    expect(found?.record.authors[0].familyName).toBe('He')
    expect(http.urls[0].searchParams.get('mailto')).toBe('reader@example.org')
  })

  it('arXiv', async () => {
    const http = recorded(recording('arxiv.xml'))
    const found = await new Arxiv(http).lookup({ ...IDS, arxivVersion: 1 })
    expect(found?.record).toMatchObject({
      externalId: '1512.03385',
      values: { title: TITLE, year: 2015, publishedOn: '2015-12-10', arxivVersion: 1 },
      venue: { abbreviation: 'arXiv', type: 'preprint' }
    })
    expect(found?.record.values.abstract).toContain('ILSVRC & COCO 2015')
    expect(found?.record.authors.map(({ name }) => name)).toEqual(AUTHORS)
    expect(http.urls[0].searchParams.get('id_list')).toBe('1512.03385v1')
  })

  it('DBLP, without its full stops and namesake numbers', async () => {
    const found = await new Dblp(recorded(recording('dblp-search.json'))).lookup(IDS)
    expect(found?.record).toMatchObject({
      externalId: 'conf/cvpr/HeZRS16',
      values: { title: TITLE, year: 2016, doi: DOI },
      venue: { name: 'CVPR', type: 'conference' }
    })
    expect(found?.record.authors.map(({ name }) => name)).toEqual(AUTHORS)
    expect(found?.record.authors[3].dblpId).toBe('68/4942')
  })

  it('OpenAlex, with the abstract put back in order', async () => {
    const http = recorded(recording('openalex.json'))
    const found = await new OpenAlex(http, () => anonymous).lookup(IDS)
    expect(found?.record).toMatchObject({
      externalId: 'W2194775991',
      values: { title: TITLE, year: 2016, pages: '770-778', doi: DOI }
    })
    expect(found?.record.values.abstract).toMatch(/^Deeper neural networks are more difficult/)
    expect(found?.record.authors[0]).toMatchObject({
      name: 'Kaiming He',
      orcid: '0000-0001-7318-9658',
      openalexId: 'A5100700361'
    })
    expect([...http.urls[0].searchParams.keys()]).toEqual(['select'])
  })

  it('Semantic Scholar', async () => {
    const http = recorded(recording('semantic-scholar.json'))
    const found = await new SemanticScholar(http).lookup({ ...IDS, doi: null })
    expect(found?.record).toMatchObject({
      values: { title: TITLE, doi: DOI, arxivId: '1512.03385' },
      venue: {
        name: 'Computer Vision and Pattern Recognition',
        abbreviation: 'CVPR',
        type: 'conference'
      }
    })
    expect(http.urls[0].pathname).toContain('ARXIV:1512.03385')
  })
})

describe('searching by title', () => {
  it('copes with authors OpenAlex has not identified', async () => {
    const answer = JSON.parse(recording('openalex.json'))
    answer.authorships[0].author.id = null
    const openalex = new OpenAlex(recorded(JSON.stringify(answer)), () => anonymous)
    expect((await openalex.lookup(IDS))?.record.authors[0]).toMatchObject({ openalexId: null })
  })

  it('returns every hit as a record', async () => {
    const crossref = new Crossref(recorded(recording('crossref-search.json')), () => null)
    const openalex = new OpenAlex(recorded(recording('openalex-search.json')), () => anonymous)
    for (const source of [crossref, openalex]) {
      const found = await source.search(TITLE)
      expect(found).toHaveLength(3)
      expect(found.map(({ record }) => record.values.title)).toContain(TITLE)
    }
  })
})

describe('every source', () => {
  const sources = (http: HttpClient): (Crossref | Arxiv | Dblp | OpenAlex | SemanticScholar)[] => [
    new Crossref(http, () => null),
    new Arxiv(http),
    new Dblp(http),
    new OpenAlex(http, () => anonymous),
    new SemanticScholar(http)
  ]

  it('answers null for a paper it does not know', async () => {
    for (const source of sources(recorded(null))) {
      expect(await source.lookup(IDS), source.id).toBeNull()
      expect(await source.search(TITLE), source.id).toEqual([])
    }
  })

  it('asks nothing without an id it understands', async () => {
    const http = recorded(null)
    for (const source of sources(http)) await source.lookup(NO_IDS)
    expect(http.urls).toEqual([])
  })

  it('reads a saved raw answer to the same record', async () => {
    const http = recorded(recording('crossref.json'))
    const source = new Crossref(http, () => null)
    const { raw, record } = (await source.lookup(IDS))!
    expect(source.parse(JSON.parse(JSON.stringify(raw)))).toEqual(record)
  })
})

describe('the HTTP client', () => {
  const client = (fetch: (url: string) => Promise<Response>, interval = 0): PoliteHttpClient =>
    new PoliteHttpClient({ fetch, minInterval: () => interval, userAgent: () => 'Whylight' })

  it('tells "no such paper" from "could not ask"', async () => {
    const answers = (status: number) => async () => new Response('x', { status })
    expect(await client(answers(404)).get('https://a.test/')).toBeNull()
    // 202 is the bot check DBLP serves.
    for (const status of [202, 429, 503]) {
      await expect(client(answers(status)).get('https://a.test/')).rejects.toThrow(
        SourceUnavailableError
      )
    }
    const offline = client(() => Promise.reject(new TypeError('fetch failed')))
    await expect(offline.get('https://a.test/')).rejects.toThrow(SourceUnavailableError)
  })

  it('tries once more after a short rate limit, but not after a long one', async () => {
    vi.useFakeTimers()
    onTestFinished(() => void vi.useRealTimers())
    const answering = (retryAfter: string): { asked: () => number; answer: Promise<unknown> } => {
      let asked = 0
      const http = client(async () =>
        ++asked === 1
          ? new Response('', { status: 429, headers: { 'retry-after': retryAfter } })
          : new Response('data')
      )
      return { asked: () => asked, answer: http.get('https://a.test/').catch(() => 'gave up') }
    }
    const [short, long] = [answering('1'), answering('600')]
    await vi.runAllTimersAsync()
    expect([await short.answer, short.asked()]).toEqual(['data', 2])
    expect([await long.answer, long.asked()]).toEqual(['gave up', 1])
  })

  it('spaces out requests to one host, but not to different hosts', async () => {
    vi.useFakeTimers({ now: 0 })
    onTestFinished(() => void vi.useRealTimers())
    const asked: string[] = []
    const http = client(async (url) => {
      asked.push(`${new URL(url).host} at ${Date.now()}`)
      return new Response('x')
    }, 3000)
    const all = Promise.all(['a', 'a', 'b', 'a'].map((host) => http.get(`https://${host}.test/`)))
    await vi.runAllTimersAsync()
    await all
    expect(asked).toEqual(['a.test at 0', 'b.test at 0', 'a.test at 3000', 'a.test at 6000'])
  })
})

describe('cleaning text', () => {
  it.each([
    ['He, Kaiming', 'Kaiming He', 'He'],
    ['Aidan N.Gomez', 'Aidan N. Gomez', 'Gomez'],
    ['Martin Luther King, Jr.', 'Martin Luther King, Jr.', 'King']
  ])('reads the name "%s"', (raw, name, familyName) =>
    expect(author(raw)).toMatchObject({ name, familyName })
  )

  it("turns arXiv's own DOIs into arXiv ids", () => {
    expect(publisherIds('https://doi.org/10.48550/arXiv.1706.03762')).toEqual({
      arxivId: '1706.03762'
    })
    expect(publisherIds('https://doi.org/10.1109/CVPR.2016.90')).toEqual({ doi: DOI })
    expect(publisherIds(null)).toEqual({})
  })

  it('drops markup and decodes entities', () => {
    expect(plainText('<jats:title>Abstract</jats:title><jats:p>A &amp; B&#x2019;s</jats:p>')).toBe(
      'A & B’s'
    )
    expect(plainText('  ')).toBeNull()
  })

  it('keeps text that only looks like markup', () => {
    expect(plainText('Learning when n < 10 and p > 0.5')).toBe('Learning when n < 10 and p > 0.5')
  })

  it.each([
    [
      'Proceedings of the 34th International Conference on Machine Learning',
      'International Conference on Machine Learning'
    ],
    ['Nature', 'Nature'],
    ['neural information processing systems', 'Neural Information Processing Systems'],
    ['2016', '2016']
  ])('names the venue of "%s"', (raw, name) => {
    expect(venue(raw)?.name).toBe(name)
  })
})

describe('GROBID', () => {
  const PDF = fixture('lanterns-v1.pdf')

  it('reads the header of a PDF', async () => {
    let sent: { url: string; body: FormData } | undefined
    const http: HttpClient = {
      get: async () => null,
      post: async (url, body) => {
        sent = { url, body }
        return recording('grobid.xml')
      }
    }
    const found = await new Grobid(http, () => 'http://localhost:8070/').read(PDF)
    expect(sent?.url).toBe('http://localhost:8070/api/processHeaderDocument')
    expect(sent?.body.get('input')).toBeInstanceOf(Blob)
    expect(sent?.body.get('consolidateHeader')).toBe('0')
    expect(found?.record).toMatchObject({
      values: {
        title: 'Lanterns in the Margin: Why Readers Forget Their Own Annotations',
        abstract: 'Readers mark far more than they later use.',
        year: 2024,
        publishedOn: '2024-03-05',
        publisher: 'Example Press',
        doi: '10.5555/lanterns.2024.1',
        keywords: 'annotation, memory'
      },
      authors: [
        { name: 'Ada Moreno', familyName: 'Moreno', affiliation: 'University of Example & Co' },
        { name: 'Ravi K Okafor', orcid: '0000-0002-1825-0097' }
      ],
      venue: { name: 'Journal of Reading Studies', type: 'journal' }
    })
  })

  it('sends nothing while it is off', async () => {
    const http = recorded(recording('grobid.xml'))
    expect(await new Grobid(http, () => null).read(PDF)).toBeNull()
    expect(http.urls).toEqual([])
  })

  it('tells whether it is running', async () => {
    const isAlive = (get: HttpClient['get']): Promise<boolean> =>
      new Grobid({ get, post: async () => null }, () => null).isAlive('http://localhost:8070')
    expect(await isAlive(async () => 'true\n')).toBe(true)
    expect(await isAlive(async () => '<html>Something else</html>')).toBe(false)
    const fail = async (): Promise<never> => {
      throw new SourceUnavailableError('down')
    }
    expect(await isAlive(fail)).toBe(false)
    expect(await isAlive(async () => new URL('not a url').href)).toBe(false)
  })
})
