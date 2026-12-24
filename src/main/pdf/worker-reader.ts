import type { Worker } from 'node:worker_threads'
import type { PageAnchor } from '../../shared/entities'
import type { PdfAnalysis, PdfReader, TextSpan } from './pdf-reader'
import type { PdfWorkerRequest, PdfWorkerResponse } from './worker-protocol'

interface PendingCall {
  resolve: (value: never) => void
  reject: (error: Error) => void
}

/** Runs a PdfjsReader in a worker thread. A crash fails the calls in flight and starts a new worker. */
export class WorkerPdfReader implements PdfReader {
  private worker: Worker | null = null
  private nextId = 1
  private readonly pending = new Map<number, PendingCall>()

  constructor(private readonly createWorker: () => Worker) {}

  analyze(path: string): Promise<PdfAnalysis> {
    return this.call({ method: 'analyze', args: [path] })
  }

  measure(path: string, spans: TextSpan[]): Promise<PageAnchor[]> {
    return this.call({ method: 'measure', args: [path, spans] })
  }

  async close(): Promise<void> {
    await this.worker?.terminate()
  }

  private call<T>(request: PdfWorkerRequest): Promise<T> {
    const worker = (this.worker ??= this.start())
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      worker.postMessage({ id, request })
    })
  }

  private start(): Worker {
    const worker = this.createWorker()
    worker.on('message', (response: PdfWorkerResponse) => {
      const call = this.pending.get(response.id)
      this.pending.delete(response.id)
      if (response.ok) call?.resolve(response.value as never)
      else call?.reject(new Error(response.message))
    })
    worker.on('error', (error) => this.failPending(error))
    worker.on('exit', () => {
      this.worker = null
      this.failPending(new Error('The PDF worker stopped'))
    })
    return worker
  }

  private failPending(error: unknown): void {
    const reason = error instanceof Error ? error : new Error(String(error))
    for (const { reject } of this.pending.values()) reject(reason)
    this.pending.clear()
  }
}
