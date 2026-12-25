/** The source could not be asked: offline, rate limited, or down. Worth trying again later. */
export class SourceUnavailableError extends Error {}

export interface HttpClient {
  /** Null when the source answers that it has no such thing. */
  get(url: string, options?: { headers?: Record<string, string> }): Promise<string | null>
  post(url: string, body: FormData, options?: PostOptions): Promise<string | null>
}

interface PostOptions {
  headers?: Record<string, string>
  timeoutMs?: number
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

interface HttpOptions {
  fetch: Fetch
  /** Shortest time between two requests to a host, in milliseconds. */
  minInterval: (host: string) => number
  userAgent: () => string
}

const TIMEOUT_MS = 12_000
/** Rate limits are usually over in a moment. Longer waits are left to the job queue. */
const BUSY_STATUSES = new Set([429, 503])
const RETRY_MS = 2000
const LONGEST_RETRY_MS = 5000

/** Spaces out requests per host, so no source is asked faster than it allows. */
export class PoliteHttpClient implements HttpClient {
  private readonly nextSlot = new Map<string, number>()

  constructor(private readonly options: HttpOptions) {}

  get(
    url: string,
    { headers = {} }: { headers?: Record<string, string> } = {}
  ): Promise<string | null> {
    return this.request(url, { headers })
  }

  post(
    url: string,
    body: FormData,
    { headers = {}, timeoutMs }: PostOptions = {}
  ): Promise<string | null> {
    return this.request(url, { method: 'POST', body, headers }, timeoutMs)
  }

  private async request(
    url: string,
    init: RequestInit,
    timeoutMs = TIMEOUT_MS
  ): Promise<string | null> {
    const { host } = new URL(url)
    const send = (): Promise<Response> => this.send(host, url, init, timeoutMs)
    let response = await send()
    const retryMs = Number(response.headers.get('retry-after')) * 1000 || RETRY_MS
    if (BUSY_STATUSES.has(response.status) && retryMs <= LONGEST_RETRY_MS) {
      this.nextSlot.set(host, Math.max(Date.now() + retryMs, this.nextSlot.get(host) ?? 0))
      response = await send()
    }
    if (response.status === 404) return null
    // DBLP answers 202 with a bot check instead of data.
    if (response.status !== 200) {
      throw new SourceUnavailableError(`${host} answered ${response.status}`)
    }
    return response.text()
  }

  private async send(
    host: string,
    url: string,
    init: RequestInit,
    timeoutMs: number
  ): Promise<Response> {
    await this.waitForTurn(host)
    const headers = { 'User-Agent': this.options.userAgent(), ...init.headers }
    try {
      const signal = AbortSignal.timeout(timeoutMs)
      return await this.options.fetch(url, { ...init, headers, signal })
    } catch (error) {
      throw new SourceUnavailableError(`${host} could not be reached`, { cause: error })
    }
  }

  private async waitForTurn(host: string): Promise<void> {
    const now = Date.now()
    const slot = Math.max(now, this.nextSlot.get(host) ?? 0)
    this.nextSlot.set(host, slot + this.options.minInterval(host))
    if (slot > now) await new Promise((resolve) => setTimeout(resolve, slot - now))
  }
}

/** Sources sometimes answer with an error page instead of data. */
export function parseJson<T>(text: string, source: string): T {
  try {
    return JSON.parse(text) as T
  } catch (error) {
    throw new SourceUnavailableError(`${source} did not answer with data`, { cause: error })
  }
}
