import { createHash } from 'node:crypto'
import { constants, createReadStream, existsSync } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import { join, parse } from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { FileKind } from '../../shared/entities'

const SUBFOLDER: Record<FileKind, string> = { paper: 'Papers', notes: 'Notes' }
const MAX_NAME_LENGTH = 120

/** The visible folder that holds Whylight's own copies of PDFs. It never modifies or deletes one. */
export class LibraryFolder {
  /** `root` is a function because the folder can change in Settings. */
  constructor(private readonly root: () => string) {}

  pathOf(fileName: string): string {
    const parts = fileName.split('/')
    // Names also come from backup files, which must not reach outside this folder.
    if (parts.some((part) => part === '' || part === '.' || part === '..' || /[\\:]/.test(part))) {
      throw new Error(`Invalid library file name: ${fileName}`)
    }
    return join(this.root(), ...parts)
  }

  has(fileName: string): boolean {
    return existsSync(this.pathOf(fileName))
  }

  /** Copies a PDF in and returns its name relative to the library folder. */
  async add(source: string, originalName: string, kind: FileKind): Promise<string> {
    await mkdir(join(this.root(), SUBFOLDER[kind]), { recursive: true })
    const base = safeName(parse(originalName).name)
    for (let copy = 1; ; copy++) {
      const fileName = `${SUBFOLDER[kind]}/${copy === 1 ? base : `${base} (${copy})`}.pdf`
      try {
        await copyFile(source, this.pathOf(fileName), constants.COPYFILE_EXCL)
        return fileName
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        // Undoing an import leaves its copy behind, so importing again finds the same file.
        if ((await sha256Of(this.pathOf(fileName))) === (await sha256Of(source))) return fileName
      }
    }
  }

  /** Puts a PDF back where the library expects it, for example after a restore. */
  async putBack(source: string, fileName: string): Promise<void> {
    const target = this.pathOf(fileName)
    await mkdir(join(target, '..'), { recursive: true })
    await copyFile(source, target)
  }
}

/** Windows forbids some characters in names, and names that end in a dot or a space. */
export function safeName(name: string): string {
  const cleaned = name
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, MAX_NAME_LENGTH)
    .replace(/[. ]+$/, '')
    .trim()
  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(cleaned)
  return cleaned === '' || reserved ? `paper ${cleaned}`.trim() : cleaned
}

export async function sha256Of(path: string): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(path), hash)
  return hash.digest('hex')
}
