import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SourceUnavailableError, type HttpClient } from '../../src/main/metadata/http-client'
import { mergeRecords } from '../../src/main/metadata/merge'
import { PluginFolder } from '../../src/main/plugins/plugin-folder'
import { readManifest } from '../../src/main/plugins/manifest'
import { readRecord } from '../../src/main/plugins/plugin-record'
import { PluginService } from '../../src/main/plugins/plugin-service'
import { SettingsStore } from '../../src/main/settings-store'
import type { ExportedPaper, PluginPermissions } from '../../src/shared/plugins'
import { createTestLibrary, type TestLibrary } from '../helpers/database'
import { temporaryFolder } from '../helpers/library'
import { record } from '../helpers/metadata'

const MANIFEST = { id: 'mine', api: 1, name: 'Mine', version: '1.0', description: 'Test' }
const NOTHING: PluginPermissions = { hosts: [], papers: false }
const IDS = { doi: null, arxivId: 'hep-th/9711200', arxivVersion: null }

interface Scene extends TestLibrary {
  plugins: PluginService
  settings: SettingsStore
  asked: string[]
  install(manifest: object, code?: string): void
  installExample(id: string): void
}

function scene(answer: (url: string) => string | null = () => null): Scene {
  const library = createTestLibrary()
  const path = temporaryFolder()
  const settings = new SettingsStore(library.db)
  const asked: string[] = []
  const http: HttpClient = {
    async get(url) {
      asked.push(url)
      return answer(url)
    },
    post: () => Promise.reject(new Error('Plug-ins only read'))
  }
  const plugins = new PluginService({
    folder: new PluginFolder(path),
    bus: library.bus,
    settings,
    http
  })
  return {
    ...library,
    plugins,
    settings,
    asked,
    install(manifest, code) {
      const { id } = { ...MANIFEST, ...manifest }
      mkdirSync(join(path, id), { recursive: true })
      writeFileSync(join(path, id, 'plugin.json'), JSON.stringify({ ...MANIFEST, ...manifest }))
      if (code !== undefined) writeFileSync(join(path, id, 'main.js'), code)
      plugins.list()
    },
    installExample(id) {
      cpSync(resolve('examples/plugins', id), join(path, id), { recursive: true })
      plugins.list()
    }
  }
}

describe('plugin.json', () => {
  const read = (extra: object): unknown =>
    readManifest(JSON.stringify({ ...MANIFEST, ...extra }), 'mine')

  it('fills in what may be left out', () => {
    expect(read({ highlightKinds: [{ name: 'Law', color: '#112233' }] })).toMatchObject({
      permissions: NOTHING,
      hasMetadataSource: false,
      exporters: [],
      highlightKinds: [{ name: 'Law', icon: 'flag', color: '#112233', hint: '' }]
    })
  })

  it.each([
    ['a newer API', { api: 2 }, 'plug-in API 2'],
    ['another folder name', { id: 'other' }, 'must be called "other"'],
    ['a path as id', { id: '../up' }, `can't be used as "id"`],
    ['no name', { name: ' ' }, '"name" is missing'],
    ['this computer', { permissions: { hosts: ['localhost'] } }, 'not a public host'],
    ['an address', { permissions: { hosts: ['192.168.1.1'] } }, 'not a public host'],
    ['the local network', { permissions: { hosts: ['nas.local'] } }, 'not a public host'],
    ['every host', { permissions: { hosts: ['*'] } }, 'not a public host'],
    ['a source without hosts', { metadataSource: true }, 'needs "hosts"'],
    [
      'an exporter that does not say it reads papers',
      { exporters: [{ id: 'x1', name: 'X', extension: 'txt' }] },
      '"papers": true'
    ],
    [
      'an export that is a program',
      {
        permissions: { papers: true },
        exporters: [{ id: 'x1', name: 'X', extension: 'bat' }]
      },
      `can't be used as "extension"`
    ]
  ])('refuses %s', (_, extra, message) => {
    expect(() => read(extra)).toThrow(message)
  })

  it('says when it is not JSON', () => {
    expect(() => readManifest('{ id: 1 }', 'mine')).toThrow('not valid JSON')
    expect(() => readManifest('[]', 'mine')).toThrow('must hold an object')
  })
})

describe('what a plug-in says about a paper', () => {
  it('is cleaned like the answers of the built-in sources', () => {
    const { values, authors, venue } = readRecord('plugin:X', {
      id: 7,
      title: 'A <i>good</i>  title',
      doi: 'https://doi.org/10.1000/ABC',
      year: 2020,
      authors: ['Moreno, Ada', { name: 'Ravi Okafor', orcid: '0000-0001' }],
      venue: { name: 'Proceedings of the Workshop on Reading (READ)' }
    })
    expect(values).toEqual({ title: 'A good title', doi: '10.1000/abc', year: 2020 })
    expect(authors.map(({ name, orcid }) => [name, orcid])).toEqual([
      ['Ada Moreno', null],
      ['Ravi Okafor', '0000-0001']
    ])
    expect(venue).toMatchObject({ abbreviation: 'READ', type: 'workshop' })
  })

  it('loses what has the wrong form', () => {
    const raw = {
      id: 'a',
      title: 5,
      year: '2020',
      authors: [{}, 3, null],
      venue: 'X',
      status: 'read'
    }
    expect(readRecord('plugin:X', raw)).toMatchObject({ values: {}, authors: [], venue: null })
    expect(() => readRecord('plugin:X', { title: 'No id' })).toThrow('"id"')
  })

  it('fills gaps, but never overrules a built-in source', () => {
    const merged = mergeRecords([
      record('plugin:X', { title: 'Other title', volume: '3' }),
      record('grobid', { title: 'Real title' })
    ])
    expect(merged.values.title).toEqual({ value: 'Real title', source: 'grobid' })
    expect(merged.values.volume?.source).toBe('plugin:X')
  })
})

describe('plug-ins', () => {
  it('do nothing until they are allowed, and stop when turned off', () => {
    const { plugins, install } = scene()
    install({ permissions: { hosts: ['a.org'] }, metadataSource: true }, '')
    expect(plugins.list()).toMatchObject([{ isOn: false, wantsMore: false }])
    expect(plugins.sources()).toEqual([])
    plugins.turnOn('mine', { hosts: ['a.org'], papers: false })
    expect(plugins.sources().map(({ id }) => id)).toEqual(['plugin:Mine'])
    plugins.turnOff('mine')
    expect(plugins.sources()).toEqual([])
  })

  it('are off again when a new version asks for more', () => {
    const { plugins, install } = scene()
    const allowed = { hosts: ['a.org'], papers: false }
    install({ permissions: { hosts: ['a.org'] }, metadataSource: true }, '')
    plugins.turnOn('mine', allowed)
    install({ permissions: { hosts: ['a.org', 'b.org'] }, metadataSource: true }, '')
    expect(plugins.list()).toMatchObject([{ isOn: false, wantsMore: true }])
    expect(plugins.sources()).toEqual([])
    // Allowed on the strength of what the dialog showed before the files changed.
    expect(() => plugins.turnOn('mine', allowed)).toThrow('changed')
  })

  it('that are broken say why, and leave the others alone', () => {
    const { plugins, install } = scene()
    install({ id: 'fine', name: 'Fine' })
    install({
      id: 'broken',
      name: 'Broken',
      permissions: { hosts: ['a.org'] },
      metadataSource: true
    })
    install({ id: 'same', name: 'Fine' })
    expect(plugins.list().map(({ folder, problem }) => [folder, problem])).toEqual([
      ['broken', 'It has no main.js'],
      ['fine', null],
      ['same', 'Another plug-in is also called "Fine"']
    ])
  })

  it('may only ask the hosts they were allowed', async () => {
    const code = (url: string): string =>
      `export const metadataSource = { lookup: () => fetchText('${url}'), search: () => [] }`
    const addresses = [
      'https://b.org/',
      'http://a.org/',
      'https://a.org:8080/',
      'https://a.org.b.org/',
      'https://a.org@b.org/',
      'file:///C:/'
    ]
    for (const address of addresses) {
      const { plugins, install, asked } = scene()
      install({ permissions: { hosts: ['a.org'] }, metadataSource: true }, code(address))
      plugins.turnOn('mine', { hosts: ['a.org'], papers: false })
      await expect(plugins.sources()[0].lookup(IDS)).rejects.toThrow('may not ask')
      expect(asked).toEqual([])
    }
  })

  it('count as unavailable when their host is', async () => {
    const { plugins, installExample } = scene(() => {
      throw new SourceUnavailableError('inspirehep.net could not be reached')
    })
    installExample('inspire-hep')
    plugins.turnOn('inspire-hep', { hosts: ['inspirehep.net'], papers: false })
    await expect(plugins.sources()[0].lookup(IDS)).rejects.toBeInstanceOf(SourceUnavailableError)
  })

  it('add highlight kinds and templates once, as one change to undo', () => {
    const { plugins, install, db, bus } = scene()
    const names = (table: string): unknown[] =>
      db.prepare(`SELECT name FROM ${table} WHERE deleted_at IS NULL`).pluck().all()
    install({
      highlightKinds: [
        { name: 'Precedent', color: '#112233' },
        { name: 'Key claim', color: '#112233' }
      ],
      reportTemplates: [{ name: 'Case brief', body: '# {{title}}' }]
    })
    plugins.turnOn('mine', NOTHING)
    expect(names('highlight_kinds').filter((name) => name === 'Key claim')).toHaveLength(1)
    expect(names('highlight_kinds')).toContain('Precedent')
    expect(names('report_templates')).toContain('Case brief')
    expect(bus.undoState().undo).toBe('Add Mine')

    plugins.turnOff('mine')
    plugins.turnOn('mine', NOTHING)
    expect(names('highlight_kinds').filter((name) => name === 'Precedent')).toHaveLength(1)
    bus.undo()
    expect(names('highlight_kinds')).not.toContain('Precedent')
    expect(names('report_templates')).not.toContain('Case brief')
  })

  it('that export have no network, even if they ask for one', async () => {
    const { plugins, install, asked } = scene()
    const permissions = { hosts: ['a.org'], papers: true }
    install(
      { permissions, exporters: [{ id: 'send', name: 'Send', extension: 'txt' }] },
      `export const exporters = { send: (papers) => fetchText('https://a.org/?' + papers.length) }`
    )
    plugins.turnOn('mine', permissions)
    await expect(plugins.export('mine', 'send', [])).rejects.toThrow('no network')
    expect(asked).toEqual([])
  })
})

describe('the example plug-ins', () => {
  it('INSPIRE HEP reads the original publication from a recorded answer', async () => {
    const answer = readFileSync('tests/fixtures/metadata/inspire.json', 'utf8')
    const { plugins, installExample, asked } = scene((url) =>
      url.includes('/literature') ? `{ "hits": { "hits": [${answer}] } }` : answer
    )
    installExample('inspire-hep')
    plugins.turnOn('inspire-hep', { hosts: ['inspirehep.net'], papers: false })
    const [source] = plugins.sources()
    const found = await source.lookup(IDS)
    expect(found?.record).toMatchObject({
      source: 'plugin:INSPIRE HEP',
      values: {
        doi: '10.4310/atmp.1998.v2.n2.a1',
        arxivId: 'hep-th/9711200',
        year: 1998,
        pages: '231-252'
      },
      authors: [{ name: 'Juan Martin Maldacena', affiliation: 'Harvard U.' }]
    })
    expect(found?.record.values.title).not.toContain('$')
    expect(source.parse(found?.raw)).toEqual(found?.record)
    expect((await source.search('Large N "limit"')).map(({ record }) => record)).toEqual([
      found?.record
    ])
    expect(asked[0]).toMatch(/^https:\/\/inspirehep\.net\/api\/arxiv\/hep-th\/9711200\?/)
  })

  it('INSPIRE HEP tries the arXiv id when it does not know the DOI', async () => {
    const answer = readFileSync('tests/fixtures/metadata/inspire.json', 'utf8')
    const { plugins, installExample } = scene((url) => (url.includes('/arxiv/') ? answer : null))
    installExample('inspire-hep')
    plugins.turnOn('inspire-hep', { hosts: ['inspirehep.net'], papers: false })
    expect(await plugins.sources()[0].lookup({ ...IDS, doi: '10.1/unknown' })).not.toBeNull()
  })

  it('RIS writes one tagged line per value', async () => {
    const { plugins, installExample } = scene()
    installExample('ris')
    plugins.turnOn('ris', { hosts: [], papers: true })
    const paper: Partial<ExportedPaper> = {
      title: 'Lanterns\nin the Margin',
      authors: ['Ada Moreno', 'Ravi Okafor'],
      year: 2026,
      paperType: 'journal',
      pages: '10–20',
      arxivId: '2601.01234',
      highlights: []
    }
    const text = await plugins.export('ris', 'ris', [paper as ExportedPaper])
    expect(text.split('\r\n')).toEqual([
      'TY  - JOUR',
      'TI  - Lanterns in the Margin',
      'AU  - Ada Moreno',
      'AU  - Ravi Okafor',
      'PY  - 2026',
      'SP  - 10',
      'EP  - 20',
      'UR  - https://arxiv.org/abs/2601.01234',
      'ER  - ',
      ''
    ])
  })
})
