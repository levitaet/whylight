import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSContext,
  type QuickJSWASMModule
} from 'quickjs-emscripten-core'

export interface SandboxCall {
  /** The plug-in's module. */
  code: string
  /** The export to use, and the function in it. */
  group: string
  name: string
  /** Copied into the sandbox as JSON. */
  args: readonly unknown[]
  /** Without it, the plug-in has no network. */
  fetchText?: (url: string) => Promise<string | null>
}

/** How long a plug-in may compute without waiting for an answer. The app stands still meanwhile. */
const COMPUTE_MS = 2000
const MEMORY_BYTES = 256 * 1024 * 1024
const STACK_BYTES = 1024 * 1024
const MAX_REQUESTS = 20

/** Runs inside the sandbox: calls the plug-in and hands results over as JSON. */
const DRIVER = `
  const waiting = new Map()
  globalThis.fetchText = (url) => new Promise((resolve, reject) => {
    waiting.set(waiting.size, { resolve, reject })
    host.request(waiting.size - 1, String(url))
  })
  globalThis.answer = (id, text, problem) => {
    const { resolve, reject } = waiting.get(id)
    if (problem === null) resolve(text)
    else reject(new Error(problem))
  }
  const describe = (error) => String(error?.message ?? error)
  try {
    const plugin = await import('plugin')
    const run = plugin[input.group]?.[input.name]
    if (typeof run !== 'function') throw new Error(\`main.js has no \${input.group}.\${input.name}\`)
    host.finish(JSON.stringify((await run(...input.args)) ?? null))
  } catch (error) {
    host.fail(describe(error))
  }
`

let engine: Promise<QuickJSWASMModule> | undefined

/**
 * Runs one function of a plug-in in a JavaScript engine of its own. The engine knows nothing but the
 * language: no files, no network, no Whylight. What a plug-in can do is exactly what it is handed.
 */
export async function runInSandbox(call: SandboxCall): Promise<unknown> {
  const quickJs = await (engine ??= newQuickJSWASMModuleFromVariant(variant))
  const runtime = quickJs.newRuntime()
  let deadline = 0
  let isOutOfTime = false
  runtime.setMemoryLimit(MEMORY_BYTES)
  runtime.setMaxStackSize(STACK_BYTES)
  runtime.setInterruptHandler(() => (isOutOfTime = Date.now() > deadline))
  runtime.setModuleLoader((name) =>
    name === 'plugin' ? call.code : { error: new Error(`"${name}" can't be imported`) }
  )
  const context = runtime.newContext()

  try {
    return await new Promise((resolve, reject) => {
      let openRequests = 0
      let requests = 0
      let isSettled = false
      const settle = (act: () => void): void => {
        isSettled = true
        act()
      }

      /** Lets the plug-in continue until it waits for an answer or is done. */
      const advance = (code: string, type: 'global' | 'module'): void => {
        if (isSettled) return
        deadline = Date.now() + COMPUTE_MS
        const problem = evaluate(context, code, type)
        if (isSettled) return
        if (isOutOfTime) settle(() => reject(new Error('The plug-in took too long')))
        else if (problem) settle(() => reject(new Error(problem)))
        else if (openRequests === 0) {
          settle(() => reject(new Error('The plug-in stopped without an answer')))
        }
      }

      const request = (id: number, url: string): void => {
        openRequests++
        const answer = (text: string | null, problem: string | null): void => {
          openRequests--
          advance(
            `answer(${JSON.stringify(id)}, ${JSON.stringify(text)}, ${JSON.stringify(problem)})`,
            'global'
          )
        }
        ask(url).then(
          (text) => answer(text, null),
          (error: Error) => answer(null, error.message)
        )
      }
      const ask = async (url: string): Promise<string | null> => {
        if (!call.fetchText) throw new Error('This part of a plug-in has no network')
        if (++requests > MAX_REQUESTS) throw new Error('The plug-in asked for too much')
        return call.fetchText(url)
      }

      expose(context, {
        request: (id, url) => request(Number(id), String(url)),
        finish: (json) => settle(() => resolve(JSON.parse(String(json)))),
        fail: (message) => settle(() => reject(new Error(String(message))))
      })
      const { group, name, args } = call
      advance(`globalThis.input = ${JSON.stringify({ group, name, args })}\n${DRIVER}`, 'module')
    })
  } finally {
    context.dispose()
    runtime.dispose()
  }
}

/** Runs code and everything it set in motion. Returns what went wrong, if anything. */
function evaluate(context: QuickJSContext, code: string, type: 'global' | 'module'): string | null {
  const started = context.evalCode(code, 'whylight.js', { type })
  if (started.error) return describe(context, started.error)
  started.value.dispose()
  const { error } = context.runtime.executePendingJobs()
  return error ? describe(context, error) : null
}

type Handle = ReturnType<QuickJSContext['newObject']>

function describe(context: QuickJSContext, error: Handle): string {
  const { message } = error.consume((handle) => context.dump(handle)) as { message?: string }
  return message ?? 'Unknown problem'
}

function expose(
  context: QuickJSContext,
  functions: Record<string, (...args: unknown[]) => void>
): void {
  using host = context.newObject()
  for (const [name, run] of Object.entries(functions)) {
    using handle = context.newFunction(name, (...args) => {
      run(...args.map((arg) => context.dump(arg) as unknown))
    })
    context.setProp(host, name, handle)
  }
  context.setProp(context.global, 'host', host)
}
