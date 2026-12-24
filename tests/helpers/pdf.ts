import { join, resolve } from 'node:path'
import { PdfjsReader } from '../../src/main/pdf/pdfjs-reader'

export const fixture = (name: string): string => resolve('tests/fixtures', name)

export const createPdfReader = (): PdfjsReader =>
  new PdfjsReader(`${join(resolve('node_modules/pdfjs-dist/cmaps'))}/`)
