/** The source could not be asked: offline, rate limited, or down. Worth trying again later. */
export class SourceUnavailableError extends Error {}

export interface HttpClient {
  /** Null when the source answers that it has no such thing. */
  get(url: string, options?: { headers?: Record<string, string> }): Promise<string | null>
  post(url: string, body: FormData): Promise<string | null>
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

interface HttpOptions {
  fetch: Fetch
  /** Shortest time between two requests to a host, in milliseconds. */
  minInterval: (host: string) => number
  userAgent: () => string
}

const TIMEOUT_MS = 20_000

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

  post(url: string, body: FormData): Promise<string | null> {
    return this.request(url, { method: 'POST', body })
  }

  private async request(url: string, init: RequestInit): Promise<string | null> {
    const { host } = new URL(url)
    await this.waitForTurn(host)
    const headers = { 'User-Agent': this.options.userAgent(), ...init.headers }
    let response: Response
    try {
      const signal = AbortSignal.timeout(TIMEOUT_MS)
      response = await this.options.fetch(url, { ...init, headers, signal })
    } catch (error) {
      throw new SourceUnavailableError(`${host} could not be reached`, { cause: error })
    }
    if (response.status === 404) return null
    // DBLP answers 202 with a bot check instead of data.
    if (response.status !== 200) {
      throw new SourceUnavailableError(`${host} answered ${response.status}`)
    }
    return response.text()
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
