import { describe, expect, it } from 'vitest'
import { runInSandbox } from '../../src/main/plugins/sandbox'

const call = (
  body: string,
  args: unknown[] = [],
  fetchText?: (url: string) => Promise<string | null>
): Promise<unknown> =>
  runInSandbox({
    code: `export const tools = { ${body} }`,
    group: 'tools',
    name: 'run',
    args,
    fetchText
  })

describe('the plug-in sandbox', () => {
  it('passes values in and out', async () => {
    expect(
      await call('run: ({ a }, b) => ({ sum: a + b, list: [1, "é"] })', [{ a: 1 }, 2])
    ).toEqual({
      sum: 3,
      list: [1, 'é']
    })
    expect(await call('run() {}')).toBeNull()
  })

  it('has nothing from Node, the browser or Whylight', async () => {
    const names = [
      'process',
      'require',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'window',
      'setTimeout'
    ]
    const seen = await call(
      `run: (names) => names.filter((name) => typeof globalThis[name] !== 'undefined')`,
      [names]
    )
    expect(seen).toEqual([])
    await expect(call(`run: () => import('node:fs')`)).rejects.toThrow("can't be imported")
    // The usual way out of Node's own "vm" module.
    await expect(
      call(`run: () => fetchText.constructor.constructor('return process')()`)
    ).rejects.toThrow('process')
  })

  it('waits for answers from the network, several at once', async () => {
    const asked: string[] = []
    const answer = await call(
      `run: async () => (await Promise.all(['a', 'b'].map(fetchText))).join() + await fetchText('c')`,
      [],
      async (url) => {
        asked.push(url)
        return url.toUpperCase()
      }
    )
    expect(answer).toBe('A,BC')
    expect(asked).toEqual(['a', 'b', 'c'])
  })

  it('has no network unless it is given, and lets the plug-in handle a refusal', async () => {
    await expect(call(`run: () => fetchText('https://example.org')`)).rejects.toThrow('no network')
    const caught = await call(
      `run: () => fetchText('x').catch((error) => 'caught ' + error.message)`,
      [],
      () => Promise.reject(new Error('refused'))
    )
    expect(caught).toBe('caught refused')
  })

  it('may finish while a request is still open', async () => {
    let answerLate = (): void => {}
    const late = new Promise<string>((resolve) => (answerLate = () => resolve('late')))
    expect(await call(`run: () => { fetchText('x'); return 1 }`, [], () => late)).toBe(1)
    answerLate()
    await late
  })

  it('stops a plug-in that never ends, and keeps working afterwards', async () => {
    await expect(call('run() { while (true) {} }')).rejects.toThrow('took too long')
    await expect(call('run: () => new Promise(() => {})')).rejects.toThrow('without an answer')
    await expect(
      call(`run: async () => { while (true) await fetchText('x') }`, [], async () => '')
    ).rejects.toThrow('too much')
    expect(await call('run: () => 1')).toBe(1)
  })

  it('stops a plug-in that wants all the memory', async () => {
    await expect(
      call(`run() { const all = []; while (true) all.push(new Array(1e6).fill(all.length)) }`)
    ).rejects.toThrow()
    expect(await call('run: () => 1')).toBe(1)
  })

  it('says what is wrong with the code', async () => {
    await expect(call(`run() { throw new Error('No title') }`)).rejects.toThrow('No title')
    await expect(call('run( {')).rejects.toThrow()
    await expect(call('walk() {}')).rejects.toThrow('main.js has no tools.run')
  })
})
