import { onTestFinished, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PaperMatcher } from '../../src/main/library/paper-matcher'
import { noteText } from '../../src/main/zotero/note-text'
import { readZotero } from '../../src/main/zotero/read-zotero'
import { ZoteroImporter } from '../../src/main/zotero/zotero-importer'
import { toRecord } from '../../src/main/zotero/zotero-record'
import { listHighlights } from '../../src/main/db/queries/highlights'
import { getPaper, listPapers } from '../../src/main/db/queries/papers'
import type { ZoteroItem } from '../../src/main/zotero/zotero-library'
import { dumpUserData } from '../helpers/database'
import { createLibrary, temporaryFolder, type LibraryHarness } from '../helpers/library'
import { createPdfReader } from '../helpers/pdf'
import { FakeZotero } from '../helpers/zotero'

const QUOTE = 'Readers mark far more than they later use.'

interface Scene extends LibraryHarness {
  zotero: FakeZotero
  zoteroImporter: ZoteroImporter
}

function scene(): Scene {
  const library = createLibrary()
  const zotero = new FakeZotero(temporaryFolder())
  onTestFinished(() => zotero.close())
  const { db, bus, folder, pageTexts } = library
  const matcher = new PaperMatcher(db)
  const zoteroImporter = new ZoteroImporter({
    db,
    bus,
    folder,
    matcher,
    pageTexts,
    reader: createPdfReader()
  })
  return { ...library, zotero, zoteroImporter }
}

/** A paper with its PDF, as Zotero saves one from a publisher's page. */
function lanterns(zotero: FakeZotero): { item: number; pdf: number } {
  const item = zotero.item('conferencePaper', {
    title: 'Lanterns in the Margin',
    date: '2024-03-00 March 2024',
    DOI: '10.5555/lanterns',
    proceedingsTitle: 'Proceedings of the Reading Conference (READ)',
    citationKey: 'moreno2024'
  })
  zotero.authors(item, ['Ada', 'Moreno'], ['Ravi', 'Okafor'])
  return { item, pdf: zotero.pdf(item, 'lanterns-v1.pdf') }
}

/** Where a quote really is on the page, as Zotero would have saved it. */
async function rectsOf(
  { importFixture, highlight }: LibraryHarness,
  words: string
): Promise<number[][]> {
  const { paperId } = await importFixture('lanterns-v1.pdf')
  return (await highlight(paperId, words)).anchors[0].rects
}

describe('importing from Zotero', () => {
  it('brings over papers with metadata, collections, tags and notes', async () => {
    const { zotero, zoteroImporter, db, folder } = scene()
    const { item } = lanterns(zotero)
    const thesis = zotero.collection('Thesis', null)
    zotero.collection('Related work', thesis, item)
    zotero.tag(item, 'annotation')
    zotero.tag(item, 'Computer Science - HCI', { isAutomatic: true })
    zotero.note(item, '<h1>Summary</h1><p>Marks are <b>rarely</b> read &amp; used.</p>')

    const preview = await zoteroImporter.preview(zotero.folder)
    expect(preview).toMatchObject({ papers: 1, withoutPdf: 0, collections: 2, notes: 1 })
    const result = await zoteroImporter.import(zotero.folder, {})
    expect(result).toMatchObject({ added: 1, updated: 0, problems: [] })

    const [{ id }] = listPapers(db, (name) => !folder.has(name))
    const { paper, authors, venue, fieldSources } = getPaper(db, id, () => false)
    expect(paper).toMatchObject({
      title: 'Lanterns in the Margin',
      year: 2024,
      publishedOn: '2024-03',
      doi: '10.5555/lanterns',
      citationKey: 'moreno2024',
      metadataState: 'found'
    })
    expect(authors.map(({ printedName }) => printedName)).toEqual(['Ada Moreno', 'Ravi Okafor'])
    expect(venue).toMatchObject({ name: 'Reading Conference', abbreviation: 'READ' })
    expect(fieldSources.every(({ source, locked }) => source === 'zotero' && !locked)).toBe(true)

    const values = (sql: string): unknown[] => db.prepare(sql).pluck().all()
    expect(values('SELECT name FROM tags')).toEqual(['annotation'])
    expect(values('SELECT body FROM notes')).toEqual(['Summary\n\nMarks are rarely read & used.'])
    expect(
      values(`SELECT p.name || '/' || c.name FROM collection_papers
              JOIN collections c ON c.id = collection_id JOIN collections p ON p.id = c.parent_id`)
    ).toEqual(['Thesis/Related work'])
  })

  it('places highlights on their words, with the comment as the reason', async () => {
    const { zotero, zoteroImporter, db } = scene()
    const { pdf } = lanterns(zotero)
    zotero.annotate(pdf, {
      text: QUOTE,
      comment: 'My <i>opening</i> claim',
      color: '#ff6666',
      rects: await rectsOf(createLibrary(), QUOTE),
      tags: ['intro']
    })
    await zoteroImporter.import(zotero.folder, { '#ff6666': 'kind-result' })
    const [{ id }] = listPapers(db, () => false)
    const [highlight] = listHighlights(db, id)
    expect(highlight).toMatchObject({
      type: 'text',
      quoteExact: QUOTE,
      reason: 'My opening claim',
      kindId: 'kind-result',
      page: 1
    })
    expect(db.prepare('SELECT count(*) FROM highlight_tags').pluck().get()).toBe(1)
  })

  it('tells apart equal words by where they are', async () => {
    const words = 'highlights'
    const reader = createPdfReader()
    const { importFixture, folder } = createLibrary()
    const { file } = await importFixture('lanterns-v1.pdf')
    const path = folder.pathOf(file.fileName)
    const { pages } = await reader.analyze(path)
    const starts = [...pages[0].matchAll(new RegExp(words, 'g'))].map(({ index }) => index)
    expect(starts.length).toBeGreaterThan(1)
    const last = starts.at(-1)!
    const [{ rects }] = await reader.measure(path, [
      { page: 1, start: last, end: last + words.length }
    ])

    const { zotero, zoteroImporter, db } = scene()
    zotero.annotate(lanterns(zotero).pdf, { text: words, rects })
    await zoteroImporter.import(zotero.folder, {})
    expect(db.prepare('SELECT sort_offset FROM highlights').pluck().get()).toBe(last)
  })

  it('keeps what has no words as an area, and margin notes as notes', async () => {
    const { zotero, zoteroImporter, db } = scene()
    const { pdf } = lanterns(zotero)
    zotero.annotate(pdf, {
      text: 'Not in this PDF at all',
      rects: [[50, 600, 200, 612]],
      offset: 9
    })
    zotero.annotate(pdf, { type: 3, comment: 'Figure 1', rects: [[60, 300, 300, 420]], offset: 90 })
    zotero.annotate(pdf, { type: 2, comment: 'Ask Lin', rects: [[10, 10, 20, 20]] })
    zotero.annotate(pdf, { type: 4 })

    expect(await zoteroImporter.preview(zotero.folder)).toMatchObject({
      highlights: 2,
      notes: 1,
      drawings: 1
    })
    const result = await zoteroImporter.import(zotero.folder, {})
    expect(result).toMatchObject({ highlights: 2, asAreas: 1 })
    expect(
      db.prepare('SELECT type, transcription, reason FROM highlights ORDER BY rowid').all()
    ).toEqual([
      { type: 'area', transcription: 'Not in this PDF at all', reason: '' },
      { type: 'area', transcription: null, reason: 'Figure 1' }
    ])
    expect(db.prepare('SELECT body FROM notes').pluck().all()).toEqual(['Page 1: Ask Lin'])
  })

  it('adds only what is new the second time, and undoes in one step', async () => {
    const { zotero, zoteroImporter, db, bus } = scene()
    const { item, pdf } = lanterns(zotero)
    zotero.collection('Thesis', null, item)
    zotero.note(item, '<p>Once</p>')
    const rects = await rectsOf(createLibrary(), QUOTE)
    zotero.annotate(pdf, { text: QUOTE, rects })
    const empty = dumpUserData(db)
    await zoteroImporter.import(zotero.folder, {})
    const first = dumpUserData(db)
    bus.undo()
    expect(dumpUserData(db)).toEqual(empty)
    bus.redo()

    expect(await zoteroImporter.import(zotero.folder, {})).toMatchObject({
      added: 0,
      updated: 1,
      highlights: 0
    })
    expect(dumpUserData(db)).toEqual(first)
    zotero.annotate(pdf, { type: 3, rects: [[1, 1, 50, 50]] })
    expect(await zoteroImporter.import(zotero.folder, {})).toMatchObject({ highlights: 1 })
  })

  it('takes papers without a PDF, and leaves out the trash and group libraries', async () => {
    const { zotero, zoteroImporter, db } = scene()
    zotero.item('journalArticle', { title: 'Only a reference' })
    zotero.pdf(zotero.item('preprint', { title: 'Not downloaded' }), 'tides.pdf', {
      isThere: false
    })
    zotero.trash(zotero.item('journalArticle', { title: 'Thrown away' }))
    zotero.item('journalArticle', { title: 'Of the group' }, { library: 2 })
    zotero.item('webpage', { title: 'A website' })
    expect(await zoteroImporter.preview(zotero.folder)).toMatchObject({ papers: 2, withoutPdf: 2 })
    await zoteroImporter.import(zotero.folder, {})
    const papers = listPapers(db, () => false)
    expect(papers.map(({ title }) => title).sort()).toEqual(['Not downloaded', 'Only a reference'])
    expect(papers.every(({ needsPdf }) => needsPdf)).toBe(true)
  })

  it('reports papers it cannot add and goes on with the rest', async () => {
    const { zotero, zoteroImporter, run, importFixture } = scene()
    const { paperId } = await importFixture('tides.pdf')
    run('paper.remove', { ids: [paperId] })
    zotero.pdf(zotero.item('preprint', { title: 'Tide Tables' }), 'tides.pdf')
    lanterns(zotero)
    expect(await zoteroImporter.import(zotero.folder, {})).toMatchObject({
      added: 1,
      problems: [{ title: 'Tide Tables', message: 'This paper is in the trash.' }]
    })
  })

  it('never writes to the Zotero folder', async () => {
    const { zotero, zoteroImporter } = scene()
    lanterns(zotero)
    const path = join(zotero.folder, 'zotero.sqlite')
    const before = readFileSync(path)
    await zoteroImporter.import(zotero.folder, {})
    expect(readFileSync(path).equals(before)).toBe(true)
  })

  it('refuses a folder that is not from Zotero', async () => {
    await expect(readZotero(temporaryFolder())).rejects.toThrow('not a Zotero data folder')
  })
})

describe('Zotero metadata', () => {
  const item = (fields: ZoteroItem['fields'], type = 'preprint'): ZoteroItem => ({
    key: 'K',
    type,
    fields,
    creators: [{ role: 'editor', firstName: '', lastName: 'OpenAI' }],
    tags: [],
    collectionIds: [],
    notes: [],
    pdfs: []
  })

  it.each([
    [{ archiveID: 'arXiv:1706.03762' }],
    [{ extra: 'arXiv:1706.03762 [cs]\nother: x' }],
    [{ url: 'http://arxiv.org/abs/1706.03762' }],
    [{ DOI: '10.48550/arXiv.1706.03762' }]
  ])('finds the arXiv id in %o', (fields) => {
    const { values } = toRecord(item(fields))
    expect(values.arxivId).toBe('1706.03762')
    expect(values.doi).toBeUndefined()
  })

  it.each([
    ['2016-06-27 2016-06-27', '2016-06-27'],
    ['2016-00-00 2016', '2016'],
    ['0000-00-00 forthcoming', undefined]
  ])('reads the date %s', (date, publishedOn) => {
    expect(toRecord(item({ date })).values.publishedOn).toBe(publishedOn)
  })

  it('names an institution as the author', () => {
    expect(toRecord(item({})).authors).toMatchObject([{ name: 'OpenAI', familyName: 'OpenAI' }])
  })
})

it('keeps the lists and paragraphs of a note', () => {
  expect(
    noteText('<div><p>First</p><ul><li><p>one</p></li><li>two</li></ul><p>a<br>b</p></div>')
  ).toBe('First\n\n- one\n- two\n\na\nb')
})
