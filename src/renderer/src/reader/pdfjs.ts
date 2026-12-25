import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// pdf.js's viewer finds the library through this global, so it must be set before the import below.
Object.assign(globalThis, { pdfjsLib: pdfjs })
export const viewerModule = import('pdfjs-dist/web/pdf_viewer.mjs')

const asset = (folder: string): string => new URL(`pdfjs/${folder}/`, document.baseURI).href

export const { OPS } = pdfjs

export function loadDocument(data: Uint8Array): pdfjs.PDFDocumentLoadingTask {
  return pdfjs.getDocument({
    data,
    cMapUrl: asset('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: asset('standard_fonts'),
    wasmUrl: asset('wasm'),
    iccUrl: asset('iccs')
  })
}
