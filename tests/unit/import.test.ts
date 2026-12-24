import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { listPapers } from '../../src/main/db/queries/papers'
import { listHighlights } from '../../src/main/db/queries/highlights'
import { dumpUserData } from '../helpers/database'
import { createLibrary, temporaryFolder } from '../helpers/library'
import { fixture } from '../helpers/pdf'

const MOVED = 'Months later the mark remains and the thought behind it is gone.'
const REMOVED = 'Colour alone helped only when the reader had kept'

describe('importing', () => {
  it('copies a batch in, stores ids and undoes it in one step', async () => {
    const { importer, bus, db, folder } = createLibrary()
    const before = dumpUserData(db)
    const progress: number[] = []
    const outcomes = await importer.importFiles(
      [fixture('lanterns-v1.pdf'), fixture('tides.pdf'), fixture('scan.pdf')],
      ({ done }) => progress.push(done)
    )
    expect(outcomes.map(({ status }) => status)).toEqual(['added', 'added', 'added'])
    expect(progress).toEqual([1, 2, 3])

    const papers = listPapers(db, (name) => !folder.has(name))
    expect(papers.map(({ title }) => title).sort()).toEqual(['lanterns-v1', 'scan', 'tides'])
    expect(papers.every(({ needsPdf }) => !needsPdf)).toBe(true)
    expect(db.prepare('SELECT doi, arxiv_id FROM papers WHERE doi IS NOT NULL').get()).toEqual({
      doi: '10.5555/lanterns.2026.7',
      arxiv_id: '2601.01234'
    })

    expect(bus.undo()).toBe('Import 3 papers')
    expect(dumpUserData(db)).toEqual(before)
  })

  it('recognizes the same file, even within one batch', async () => {
    const { importer, importFixture } = createLibrary()
    const { paperId } = await importFixture('tides.pdf')
    const copy = join(temporaryFolder(), 'another name.pdf')
    copyFileSync(fixture('tides.pdf'), copy)
    expect(await importer.importFiles([copy])).toMatchObject([{ status: 'already-here', paperId }])

    const scanCopy = join(temporaryFolder(), 'scan copy.pdf')
    copyFileSync(fixture('scan.pdf'), scanCopy)
    const outcomes = await importer.importFiles([fixture('scan.pdf'), scanCopy])
    expect(outcomes.map(({ status }) => status)).toEqual(['added', 'already-here'])
  })

  it('says when the paper is in the trash', async () => {
    const { importer, importFixture, run } = createLibrary()
    const { paperId } = await importFixture('tides.pdf')
    run('paper.remove', { ids: [paperId] })
    expect(await importer.importFiles([fixture('tides.pdf')])).toMatchObject([
      { status: 'in-trash', paperId }
    ])
  })

  it('imports the good files when another one is broken', async () => {
    const { importer } = createLibrary()
    const broken = join(temporaryFolder(), 'broken.pdf')
    writeFileSync(broken, 'not a pdf')
    const outcomes = await importer.importFiles([broken, fixture('tides.pdf')])
    expect(outcomes).toMatchObject([
      { status: 'failed', message: 'This file is not a readable PDF.' },
      { status: 'added' }
    ])
  })

  it('imports again after an undo without piling up copies', async () => {
    const { importFixture, bus } = createLibrary()
    const first = await importFixture('tides.pdf')
    bus.undo()
    const second = await importFixture('tides.pdf')
    expect(second.file.fileName).toBe(first.file.fileName)
  })

  it('never lets a file name leave the library folder', () => {
    const { folder } = createLibrary()
    for (const name of ['../x.pdf', 'Papers/../../x.pdf', 'C:/x.pdf', 'Papers\\..\\x.pdf']) {
      expect(() => folder.pathOf(name), name).toThrow(/Invalid/)
    }
  })
})

describe('another copy of a paper', () => {
  it('asks when a different version arrives', async () => {
    const { importer, importFixture } = createLibrary()
    const { paperId } = await importFixture('lanterns-v1.pdf')
    expect(await importer.importFiles([fixture('lanterns-v2.pdf')])).toMatchObject([
      { status: 'needs-decision', paperId, paperTitle: 'lanterns-v1' }
    ])
  })

  it('carries highlights to the new version and keeps the ones it cannot place', async () => {
    const { importer, importFixture, highlight, row, bus, db } = createLibrary()
    const { paperId } = await importFixture('lanterns-v1.pdf')
    const moved = await highlight(paperId, MOVED)
    const orphan = await highlight(paperId, REMOVED)
    const before = dumpUserData(db)

    const summary = await importer.attachTo(paperId, fixture('lanterns-v2.pdf'))
    expect(summary).toEqual({ attached: 0, moved: 1, orphaned: 1 })

    const after = row('highlights', moved.id)
    expect(after.anchorState).toBe('moved')
    expect(after.anchors[0].rects).not.toEqual(moved.anchors[0].rects)
    expect(row('files', after.fileId).originalName).toBe('lanterns-v2.pdf')
    expect(row('highlights', orphan.id)).toMatchObject({
      anchorState: 'orphan',
      quoteExact: orphan.quoteExact,
      reason: orphan.reason,
      deletedAt: null
    })
    expect(listHighlights(db, paperId)).toHaveLength(2)

    bus.undo()
    expect(dumpUserData(db)).toEqual(before)
  })

  it('finds orphans again when going back to the first version', async () => {
    const { importer, relinker, importFixture, highlight, row } = createLibrary()
    const { paperId, file } = await importFixture('lanterns-v1.pdf')
    const orphan = await highlight(paperId, REMOVED)
    await importer.attachTo(paperId, fixture('lanterns-v2.pdf'))
    expect(await relinker.switchTo(file.id)).toMatchObject({ orphaned: 0 })
    expect(row('highlights', orphan.id).anchors).toMatchObject([
      { page: orphan.page, start: orphan.anchors[0].start, end: orphan.anchors[0].end }
    ])
  })

  it('reconnects a missing PDF by its hash', async () => {
    const { importer, importFixture, folder } = createLibrary()
    const { paperId, file } = await importFixture('tides.pdf')
    rmSync(folder.pathOf(file.fileName))
    expect(await importer.importFiles([fixture('tides.pdf')])).toMatchObject([
      { status: 'reconnected', paperId }
    ])
    expect(existsSync(folder.pathOf(file.fileName))).toBe(true)
  })

  it('attaches another copy by itself when the paper is waiting for a PDF', async () => {
    const { importer, importFixture, folder, highlight, row } = createLibrary()
    const { paperId, file } = await importFixture('lanterns-v1.pdf')
    const { id, anchors } = await highlight(paperId, MOVED)
    rmSync(folder.pathOf(file.fileName))

    // The same version downloaded elsewhere: same text, different bytes.
    const other = join(temporaryFolder(), 'download.pdf')
    writeFileSync(
      other,
      Buffer.concat([readFileSync(fixture('lanterns-v1.pdf')), Buffer.from('\n')])
    )
    expect(await importer.importFiles([other])).toMatchObject([
      { status: 'attached', paperId, summary: { attached: 1, moved: 0, orphaned: 0 } }
    ])
    expect(row('highlights', id)).toMatchObject({ anchorState: 'attached', anchors })
  })
})
