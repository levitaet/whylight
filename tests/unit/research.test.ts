import { PDFDocument } from 'pdf-lib'
import { mkdtempSync, rmSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { createCitationKey } from '../../src/main/commands/citation-key'
import { listClips } from '../../src/main/db/queries/clips'
import { getProjectGraph, listLinks } from '../../src/main/db/queries/links'
import { getMatrix } from '../../src/main/db/queries/matrix'
import { listTrash } from '../../src/main/db/queries/trash'
import { toBibtex } from '../../src/main/export/bibtex'
import { ExportService } from '../../src/main/export/export-service'
import { markdownToPage } from '../../src/main/export/markdown'
import { selectPdfs } from '../../src/main/backup/pdf-copies'
import { SearchService } from '../../src/main/search/search-service'
import type { AuthorEntry, CommandInput } from '../../src/shared/commands'
import type { LibraryFile, MatrixColumn } from '../../src/shared/entities'
import type { BibValues } from '../../src/shared/metadata'
import type { MatrixView } from '../../src/shared/research'
import { createLibrary, temporaryFolder, type LibraryHarness } from '../helpers/library'
import { createPdfReader, fixture } from '../helpers/pdf'

const CLAIM = 'Readers mark far more than they later use.'

interface Scene extends LibraryHarness {
  lanterns: string
  tides: string
  search: SearchService
  exporter: ExportService
  /** What the save dialog was asked for. The files are in `savedAs`. */
  asked: { name: string; type: string }[]
  savedAs: string
  describePaper(paperId: string, values: BibValues, authors?: string[]): void
  matrix(columns: MatrixColumn[], source?: CommandInput<'matrix.create'>['paperSource']): MatrixView
  attachNotes(): Promise<LibraryFile>
}

async function scene(folderPath = temporaryFolder()): Promise<Scene> {
  const library = createLibrary(folderPath)
  const { db, bus, folder, run } = library
  const { paperId: lanterns } = await library.importFixture('lanterns-v1.pdf')
  const { paperId: tides } = await library.importFixture('tides.pdf')
  const search = new SearchService(db)
  const asked: Scene['asked'] = []
  const savedAs = join(folderPath, 'export')
  const exporter = new ExportService({
    db,
    bus,
    folder,
    search,
    async printPage() {
      const document = await PDFDocument.create()
      document.addPage()
      return document.save()
    },
    async chooseTarget(name, { extension }) {
      asked.push({ name, type: extension })
      return savedAs
    },
    plugins: { exporters: () => [], export: async () => '' }
  })
  return {
    ...library,
    lanterns,
    tides,
    search,
    exporter,
    asked,
    savedAs,
    describePaper: (paperId, values, authors) =>
      run('metadata.edit', { paperId, values, authors: authors?.map(authorEntry) }),
    matrix(columns, paperSource = { type: 'all' }) {
      const { id } = run('matrix.create', { name: 'Compare', paperSource, columns })
      return getMatrix(db, id, (query) => search.paperIds(query))
    },
    attachNotes: () => library.importer.attachNotes(lanterns, fixture('handwritten-notes.pdf'))
  }
}

const authorEntry = (name: string): AuthorEntry => ({
  personId: null,
  name,
  affiliation: null,
  isCorresponding: false,
  isEqualContribution: false
})

const paperEnd = (id: string): { type: 'paper'; id: string } => ({ type: 'paper', id })

describe('links', () => {
  it('show on both ends, each with its own wording', async () => {
    const { db, run, highlight, lanterns, tides } = await scene()
    const { id } = await highlight(lanterns, CLAIM)
    run('link.create', {
      typeId: 'link-extends',
      from: { type: 'highlight', id },
      to: paperEnd(tides),
      note: 'Same idea about clocks'
    })
    const [near] = listLinks(db, lanterns)
    const [far] = listLinks(db, tides)
    expect(near).toMatchObject({ label: 'extends', here: { id }, there: { id: tides } })
    expect(far).toMatchObject({ here: { id: tides }, there: { id, paperId: lanterns } })
    expect(far.label).not.toBe(near.label)
    expect(far.note).toBe('Same idea about clocks')
  })

  it('refuse duplicates, links to itself and missing items', async () => {
    const { run, lanterns, tides } = await scene()
    const link = { typeId: 'link-cites', from: paperEnd(lanterns), to: paperEnd(tides) }
    run('link.create', link)
    expect(() => run('link.create', link)).toThrow('already linked')
    expect(() => run('link.create', { ...link, to: link.from })).toThrow('itself')
    expect(() => run('link.create', { ...link, to: paperEnd('gone') })).toThrow('No row')
  })

  it('hide while an end is in the trash and come back with it', async () => {
    const { db, bus, run, lanterns, tides } = await scene()
    run('link.create', { typeId: 'link-cites', from: paperEnd(lanterns), to: paperEnd(tides) })
    run('paper.remove', { ids: [tides] })
    expect(listLinks(db, lanterns)).toEqual([])
    bus.undo()
    expect(listLinks(db, lanterns)).toHaveLength(1)
  })

  it('keep a type that is still used', async () => {
    const { run, lanterns, tides } = await scene()
    run('link.create', { typeId: 'link-cites', from: paperEnd(lanterns), to: paperEnd(tides) })
    expect(() => run('linkType.remove', { id: 'link-cites' })).toThrow('1 link')
    expect(() => run('linkType.remove', { id: 'link-answers' })).toThrow('Questions need')
  })

  it('make a graph of the papers in a project', async () => {
    const { db, run, highlight, lanterns, tides } = await scene()
    const { id } = await highlight(lanterns, CLAIM)
    const project = run('project.create', { name: 'Thesis' })
    run('link.create', {
      typeId: 'link-extends',
      from: { type: 'highlight', id },
      to: paperEnd(tides)
    })
    const setLanterns = { projectId: project.id, paperIds: [lanterns], isMember: true }
    run('project.setPapers', setLanterns)
    // The other end is outside the project.
    expect(getProjectGraph(db, project.id).edges).toEqual([])

    run('project.setPapers', { ...setLanterns, paperIds: [tides] })
    const { nodes, edges } = getProjectGraph(db, project.id)
    expect(nodes.map((node) => node.id).toSorted()).toEqual([lanterns, tides].toSorted())
    expect(edges).toMatchObject([{ from: lanterns, to: tides, label: 'extends' }])
  })
})

describe('comparison matrix', () => {
  it('fills cells from metadata and from my own fields, with the highlight behind them', async () => {
    const { run, highlight, describePaper, matrix, lanterns } = await scene()
    describePaper(lanterns, { title: 'Lanterns', year: 2026 })
    const { id: highlightId } = await highlight(lanterns, 'forty readers')
    const field = run('field.create', { name: 'Sample', type: 'number', options: [] })
    run('field.setValue', { fieldId: field.id, paperIds: [lanterns], value: 40, highlightId })

    const { columns, rows } = matrix([
      { type: 'paper', field: 'year' },
      { type: 'custom', fieldId: field.id }
    ])
    expect(columns.map(({ label }) => label)).toEqual(['Year', 'Sample'])
    expect(rows.map(({ title, cells }) => [title, ...cells.map(({ value }) => value)])).toEqual([
      ['Lanterns', 2026, 40],
      ['tides', null, null]
    ])
    expect(rows[0].cells[1].highlight).toEqual({ id: highlightId, page: 1 })
  })

  it('leaves out a column whose field was deleted', async () => {
    const { run, matrix } = await scene()
    const { id } = run('field.create', { name: 'Sample', type: 'number', options: [] })
    run('field.remove', { id })
    expect(matrix([{ type: 'custom', fieldId: id }]).columns).toEqual([])
  })

  it('takes papers from a project, a collection with its subcollections, or a saved search', async () => {
    const { run, matrix, lanterns, tides } = await scene()
    const project = run('project.create', { name: 'Thesis' })
    run('project.setPapers', { projectId: project.id, paperIds: [lanterns], isMember: true })
    const parent = run('collection.create', { name: 'Sea', parentId: null })
    const child = run('collection.create', { name: 'Tides', parentId: parent.id })
    run('collection.setPapers', { collectionId: child.id, paperIds: [tides], isMember: true })
    const saved = run('search.save', {
      name: 'Clocks',
      query: { text: 'borrowed clocks', filters: {} }
    })
    const papersOf = (type: 'project' | 'collection' | 'search', id: string): string[] =>
      matrix([], { type, id }).rows.map(({ paperId }) => paperId)
    expect(papersOf('project', project.id)).toEqual([lanterns])
    expect(papersOf('collection', parent.id)).toEqual([tides])
    expect(papersOf('search', saved.id)).toEqual([tides])
  })

  it('exports CSV that a spreadsheet reads as text', async () => {
    const { run, describePaper, exporter, asked, savedAs, lanterns, tides } = await scene()
    describePaper(lanterns, { title: '=HYPERLINK("http://x")' })
    describePaper(tides, { title: 'Tides, "borrowed" clocks', year: 1931 })
    const { id } = run('matrix.create', {
      name: 'Compare',
      paperSource: { type: 'all' },
      columns: [{ type: 'paper', field: 'year' }]
    })
    await exporter.saveMatrix(id)
    expect(asked).toEqual([{ name: 'Compare', type: 'csv' }])
    expect(await readFile(savedAs, 'utf8')).toBe(
      '\ufeffPaper,Year\r\n"\'=HYPERLINK(""http://x"")",\r\n"Tides, ""borrowed"" clocks",1931\r\n'
    )
  })
})

describe('BibTeX', () => {
  it('makes keys from author, year and title', () => {
    expect(createCitationKey('Müller', 2016, 'The Déjà Vu of Networks')).toBe('muller2016deja')
    expect(createCitationKey('van der Berg', null, null)).toBe('berg')
    expect(createCitationKey(null, null, null)).toBe('paper')
  })

  it('writes an entry with escaped text and the authors in order', async () => {
    const { describePaper, exporter, lanterns } = await scene()
    describePaper(
      lanterns,
      { title: 'Marks & Margins_1', year: 2026, pages: '10-22', doi: '10.5555/a_b' },
      ['Ada Moreno', 'Ravi Okafor']
    )
    const entry = exporter.bibtex([lanterns])
    expect(entry).toMatch(/^@misc\{moreno2026marks,/)
    expect(entry).toContain('title = {{Marks \\& Margins\\_1}}')
    expect(entry).toContain('author = {Ada Moreno and Ravi Okafor}')
    expect(entry).toContain('pages = {10--22}')
    expect(entry).toContain('doi = {10.5555/a_b}')
  })

  it('keeps a key when the paper changes, and never gives it to another', async () => {
    const { run, describePaper, exporter, lanterns, tides } = await scene()
    describePaper(lanterns, { title: 'Marks', year: 2026 }, ['Ada Moreno'])
    describePaper(tides, { title: 'Marks again', year: 2026 }, ['Ada Moreno'])
    const first = exporter.bibtex([lanterns])
    run('paper.remove', { ids: [lanterns] })
    expect(exporter.bibtex([tides])).toContain('{moreno2026marks-2,')
    run('trash.restore', { items: [{ table: 'papers', id: lanterns }] })
    describePaper(lanterns, { year: 2027 })
    expect(exporter.bibtex([lanterns]).split('\n')[0]).toBe(first.split('\n')[0])
    expect(() => run('citation.setKey', { paperId: tides, key: 'MORENO2026marks' })).toThrow(
      'Another paper'
    )
    expect(() => run('citation.setKey', { paperId: tides, key: 'a, b' })).toThrow('can have')
  })

  it('chooses the entry type from the venue, then from the kind of work', async () => {
    const { row, lanterns } = await scene()
    const paper = { ...row('papers', lanterns), title: 'Marks', citationKey: 'k' }
    const typeOf = (paperType: string | null, venueType: 'journal' | 'other' | null): string => {
      const venue = venueType && ({ name: 'V', type: venueType } as never)
      return toBibtex([{ paper: { ...paper, paperType }, authors: [], venue }]).split('{')[0]
    }
    expect(typeOf('preprint', 'journal')).toBe('@article')
    expect(typeOf('proceedings-article', 'other')).toBe('@inproceedings')
    expect(typeOf('something-new', null)).toBe('@misc')
  })
})

describe('reports', () => {
  const report = async (
    { run, exporter, savedAs, lanterns }: Scene,
    body: string
  ): Promise<string> => {
    const { id } = run('template.create', { name: 'Mine', body })
    await exporter.saveReport({
      paperId: lanterns,
      templateId: id,
      format: 'markdown',
      includePaper: false
    })
    return readFile(savedAs, 'utf8')
  }

  it('groups highlights by kind, with reasons, and leaves out empty sections', async () => {
    const library = await scene()
    const { run, highlight, exporter, savedAs, asked, lanterns } = library
    run('metadata.edit', { paperId: lanterns, values: { title: 'Lanterns *in* the margin' } })
    await highlight(lanterns, CLAIM)
    await exporter.saveReport({
      paperId: lanterns,
      templateId: 'template-paper-report',
      format: 'markdown',
      includePaper: false
    })
    const text = await readFile(savedAs, 'utf8')
    expect(asked[0]).toEqual({ name: 'Lanterns *in* the margin', type: 'md' })
    expect(text).toContain('# Lanterns \\*in\\* the margin')
    expect(text).toMatch(/## Key claims and results\n+- \*\*Because of .*\*\* \(p\. 1\)/)
    expect(text).toContain(`> ${CLAIM}`)
    expect(text).not.toContain('## Questions')
    // Nothing fills this one: it is there to write in.
    expect(text).toContain('## My analysis')
  })

  it('shows a placeholder it does not know', async () => {
    expect(await report(await scene(), '{{title}} {{tilte}} {{kind:Nope}}')).toBe(
      'lanterns-v1 {{tilte}}\n'
    )
  })

  it('puts nothing in the page that could run', () => {
    const page = markdownToPage('<script>alert(1)</script>\n\n[x](javascript:alert(1))')
    expect(page).toContain("default-src 'none'")
  })

  it('escapes HTML that comes from a paper', async () => {
    const library = await scene()
    library.describePaper(library.lanterns, { title: '<img src=x onerror=alert(1)>' })
    const page = markdownToPage(await report(library, '# {{title}}'))
    expect(page).not.toContain('<img')
    expect(page).toContain('&lt;img')
  })

  it('adds the paper with its highlights drawn in, without touching the original', async () => {
    const { highlight, exporter, folder, savedAs, lanterns } = await scene()
    await highlight(lanterns, CLAIM)
    const original = folder.pathOf('Papers/lanterns-v1.pdf')
    const before = await readFile(original)
    const options = {
      paperId: lanterns,
      templateId: 'template-paper-report',
      format: 'pdf'
    } as const
    await exporter.saveReport({ ...options, includePaper: false })
    const reportOnly = await PDFDocument.load(await readFile(savedAs))
    await exporter.saveReport({ ...options, includePaper: true })
    const whole = await readFile(savedAs)
    const paper = await PDFDocument.load(before)
    expect((await PDFDocument.load(whole)).getPageCount()).toBe(
      reportOnly.getPageCount() + paper.getPageCount()
    )
    expect(await readFile(original)).toEqual(before)
    // The text of the paper is still there under the colour.
    const path = join(temporaryFolder(), 'whole.pdf')
    await writeFile(path, whole)
    const { pages } = await createPdfReader().analyze(path)
    expect(pages[1]).toContain('Lanterns in the Margin')
  })
})

describe('handwritten notes', () => {
  let library: Scene
  let notes: LibraryFile
  // These tests only read, so they share one library.
  beforeAll(async () => {
    const root = mkdtempSync(join(tmpdir(), 'whylight-test-'))
    library = await scene(root)
    notes = await library.attachNotes()
    return () => rmSync(root, { recursive: true, force: true })
  })

  it('knows whether handwriting was recognized', () => {
    expect(notes).toMatchObject({ kind: 'notes', hasText: true, pageCount: 2, isPrimary: false })
    expect(notes.fileName).toMatch(/^Notes\//)
  })

  it('finds recognized words, says they are handwritten and refuses the same PDF twice', async () => {
    const { search, lanterns } = library
    const { groups } = search.search({ text: 'thesis notes', filters: {} })
    const [hit] = groups.find(({ paperId }) => paperId === lanterns)!.hits
    expect(hit).toMatchObject({ type: 'page', fileId: notes.id, isHandwritten: true })
    await expect(library.attachNotes()).rejects.toThrow('already in your library')
  })

  it('go into every backup, whatever the setting', () => {
    const included = selectPdfs(library.db, 'none').filter((pdf) => pdf.included)
    expect(included.map(({ sha256 }) => sha256)).toEqual([notes.sha256])
  })

  it('are suggested only when a search finds little', () => {
    const { search } = library
    const hint = (text: string): string[] =>
      search.search({ text, filters: {} }).notesToCheck.map(({ name }) => name)
    // The tablet read "hugs" where the pen wrote "huge".
    expect(hint('huge effect')).toEqual(['handwritten-notes.pdf'])
    expect(hint('')).toEqual([])
  })
})

describe('handwriting clips', () => {
  const clip = (fileId: string, highlightId: string | null): CommandInput<'clip.create'> => ({
    fileId,
    page: 1,
    rect: [50, 700, 400, 740],
    transcription: 'Lantern problem',
    highlightId
  })

  it('can be in several places and never go out of sight', async () => {
    const { db, run, highlight, attachNotes, lanterns } = await scene()
    const [notes, first, second] = [
      await attachNotes(),
      await highlight(lanterns, CLAIM),
      await highlight(lanterns, 'forty readers')
    ]
    const { id } = run('clip.create', clip(notes.id, first.id))
    run('clip.file', { id, highlightId: second.id, isFiled: true })
    run('clip.file', { id, highlightId: second.id, isFiled: true })
    const [found] = listClips(db, lanterns)
    expect(found.highlightIds.toSorted()).toEqual([first.id, second.id].toSorted())
    expect(found.isInExtraNotes).toBe(false)

    run('highlight.remove', { ids: [first.id] })
    expect(listClips(db, lanterns)[0]).toMatchObject({
      highlightIds: [second.id],
      isInExtraNotes: false
    })
    run('clip.file', { id, highlightId: second.id, isFiled: false })
    expect(listClips(db, lanterns)[0]).toMatchObject({ highlightIds: [], isInExtraNotes: true })
  })

  it('leave search with their PDF, and both can be restored', async () => {
    const { db, run, search, attachNotes, lanterns } = await scene()
    const notes = await attachNotes()
    run('clip.create', { ...clip(notes.id, null), transcription: 'zeppelin' })
    const found = (): number => search.search({ text: 'zeppelin', filters: {} }).paperCount
    expect(found()).toBe(1)
    run('notesFile.remove', { id: notes.id })
    expect(found()).toBe(0)
    expect(listClips(db, lanterns)).toEqual([])
    const [item] = listTrash(db)
    expect(item).toMatchObject({ table: 'files', label: 'handwritten-notes.pdf' })
    run('trash.restore', { items: [item] })
    expect(found()).toBe(1)
  })

  it('refuse to remove the PDF of a paper as if it were notes', async () => {
    const { run, importFixture } = await scene()
    const { file } = await importFixture('scan.pdf')
    expect(() => run('notesFile.remove', { id: file.id })).toThrow('not a PDF of notes')
  })
})
