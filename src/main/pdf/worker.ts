import 'pdfjs-dist/legacy/build/pdf.worker.mjs'
import { parentPort, workerData } from 'node:worker_threads'
import { PdfjsReader } from './pdfjs-reader'
import type { PdfWorkerRequest, PdfWorkerResponse } from './worker-protocol'

const reader = new PdfjsReader((workerData as { cMapFolder: string }).cMapFolder)

async function answer(request: PdfWorkerRequest): Promise<unknown> {
  switch (request.method) {
    case 'analyze':
      return reader.analyze(...request.args)
    case 'measure':
      return reader.measure(...request.args)
  }
}

parentPort!.on('message', async ({ id, request }: { id: number; request: PdfWorkerRequest }) => {
  let response: PdfWorkerResponse
  try {
    response = { id, ok: true, value: await answer(request) }
  } catch (error) {
    response = { id, ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  parentPort!.postMessage(response)
})
