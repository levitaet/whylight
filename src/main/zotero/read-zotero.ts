import BetterSqlite3, { type Database } from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { PdfRect } from '../../shared/entities'
import type {
  ZoteroAnnotation,
  ZoteroAnnotationType,
  ZoteroCollection,
  ZoteroCreator,
  ZoteroItem,
  ZoteroLibrary,
  ZoteroPdf
} from './zotero-library'

const DATABASE = 'zotero.sqlite'
const ANNOTATION_TYPES: Record<number, ZoteroAnnotationType> = {
  1: 'highlight',
  2: 'note',
  3: 'image',
  4: 'drawing',
  5: 'highlight',
  6: 'note'
}
/** Typed by the user. The others come from publishers and would flood the tag list. */
const MANUAL_TAG = 0

/** Reads a Zotero data folder. Works on a copy, so Zotero may be open and is never written to. */
export async function readZotero(folder: string): Promise<ZoteroLibrary> {
  if (!existsSync(join(folder, DATABASE))) {
    throw new Error('This is not a Zotero data folder: it has no zotero.sqlite')
  }
  const copy = await mkdtemp(join(tmpdir(), 'whylight-zotero-'))
  try {
    // Recent changes may still be in the write-ahead log.
    for (const name of [DATABASE, `${DATABASE}-wal`]) {
      if (existsSync(join(folder, name))) await copyFile(join(folder, name), join(copy, name))
    }
    const db = new BetterSqlite3(join(copy, DATABASE))
    try {
      return new ZoteroReader(db, folder).read()
    } finally {
      db.close()
    }
  } finally {
    await rm(copy, { recursive: true, force: true })
  }
}

interface AttachmentRow {
  id: number
  parentId: number | null
  key: string
  path: string
}

interface AnnotationRow {
  id: number
  pdfId: number
  type: number
  text: string | null
  comment: string | null
  color: string | null
  position: string
  /** Page, characters before it on the page, and distance from the top: 00003|001234|00567. */
  sortIndex: string
}

/** Only the user's own library: group libraries belong to others too. */
const OWN_ITEMS = `items i JOIN libraries l ON l.libraryID = i.libraryID AND l.type = 'user'
  JOIN itemTypes t ON t.itemTypeID = i.itemTypeID
  LEFT JOIN deletedItems d ON d.itemID = i.itemID`

class ZoteroReader {
  constructor(
    private readonly db: Database,
    private readonly folder: string
  ) {
    const annotations = db.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'itemAnnotations'`)
    if (!annotations.get()) {
      throw new Error('This library is from an old Zotero. Open it once in Zotero 6 or newer.')
    }
  }

  read(): ZoteroLibrary {
    const fields = this.fields()
    const creators = this.grouped<ZoteroCreator>(
      `SELECT itemID AS itemId, creatorType AS role, firstName, lastName FROM itemCreators
       JOIN creators USING (creatorID) JOIN creatorTypes USING (creatorTypeID)
       ORDER BY itemID, orderIndex`
    )
    const tags = this.tags()
    const notes = this.grouped<{ note: string }>(
      `SELECT n.parentItemID AS itemId, n.note FROM itemNotes n
       LEFT JOIN deletedItems d ON d.itemID = n.itemID
       WHERE d.itemID IS NULL AND n.parentItemID IS NOT NULL AND n.note IS NOT NULL`
    )
    const memberships = this.grouped<{ collectionId: number }>(
      'SELECT itemID AS itemId, collectionID AS collectionId FROM collectionItems'
    )
    const pdfs = Map.groupBy(this.pdfs(tags), ({ parentId }) => parentId)
    const collectionIds = (id: number): number[] =>
      (memberships.get(id) ?? []).map(({ collectionId }) => collectionId)

    const items = this.db
      .prepare(
        `SELECT i.itemID AS id, i.key, t.typeName AS type FROM ${OWN_ITEMS}
         WHERE d.itemID IS NULL AND t.typeName NOT IN ('attachment', 'note', 'annotation')
         ORDER BY i.dateAdded, i.itemID`
      )
      .all() as { id: number; key: string; type: string }[]

    return {
      items: [
        ...items.map(({ id, key, type }) => ({
          key,
          type,
          fields: fields.get(id) ?? {},
          creators: creators.get(id) ?? [],
          tags: tags.get(id) ?? [],
          collectionIds: collectionIds(id),
          notes: (notes.get(id) ?? []).map(({ note }) => note),
          pdfs: (pdfs.get(id) ?? []).map(({ pdf }) => pdf)
        })),
        // PDFs that were added without looking up what they are.
        ...(pdfs.get(null) ?? []).map(({ id, key, pdf }): ZoteroItem => ({
          key,
          type: 'attachment',
          fields: {},
          creators: [],
          tags: tags.get(id) ?? [],
          collectionIds: collectionIds(id),
          notes: [],
          pdfs: [pdf]
        }))
      ],
      collections: this.collections()
    }
  }

  private fields(): Map<number, Record<string, string>> {
    const rows = this.grouped<{ name: string; value: unknown }>(
      `SELECT itemID AS itemId, fieldName AS name, value FROM itemData
       JOIN fieldsCombined USING (fieldID) JOIN itemDataValues USING (valueID)`
    )
    return new Map(
      [...rows].map(([id, values]) => [
        id,
        Object.fromEntries(values.map(({ name, value }) => [name, String(value)]))
      ])
    )
  }

  private tags(): Map<number, string[]> {
    const rows = this.grouped<{ name: string }>(
      `SELECT itemID AS itemId, name FROM itemTags JOIN tags USING (tagID)
       WHERE type = ${MANUAL_TAG} ORDER BY name`
    )
    return new Map([...rows].map(([id, tags]) => [id, tags.map(({ name }) => name)]))
  }

  private pdfs(
    tags: ReadonlyMap<number, string[]>
  ): { id: number; key: string; parentId: number | null; pdf: ZoteroPdf }[] {
    const annotations = this.annotations(tags)
    const rows = this.db
      .prepare(
        `SELECT a.itemID AS id, a.parentItemID AS parentId, i.key, a.path
         FROM ${OWN_ITEMS} JOIN itemAttachments a ON a.itemID = i.itemID
         WHERE d.itemID IS NULL AND a.path IS NOT NULL AND a.contentType = 'application/pdf'
         ORDER BY i.dateAdded, a.itemID`
      )
      .all() as AttachmentRow[]
    return rows.map(({ id, parentId, key, path }) => {
      const file = this.pathOf(key, path)
      return {
        id,
        key,
        parentId,
        pdf: { path: file, exists: existsSync(file), annotations: annotations.get(id) ?? [] }
      }
    })
  }

  private annotations(tags: ReadonlyMap<number, string[]>): Map<number, ZoteroAnnotation[]> {
    const rows = this.db
      .prepare(
        `SELECT a.itemID AS id, a.parentItemID AS pdfId, a.type, a.text, a.comment, a.color,
           a.position, a.sortIndex
         FROM itemAnnotations a LEFT JOIN deletedItems d ON d.itemID = a.itemID
         WHERE d.itemID IS NULL ORDER BY a.sortIndex`
      )
      .all() as AnnotationRow[]
    const byPdf = new Map<number, ZoteroAnnotation[]>()
    for (const row of rows) {
      const annotation = toAnnotation(row, tags.get(row.id) ?? [])
      if (annotation) byPdf.set(row.pdfId, [...(byPdf.get(row.pdfId) ?? []), annotation])
    }
    return byPdf
  }

  private collections(): ZoteroCollection[] {
    return this.db
      .prepare(
        `WITH RECURSIVE tree (id, parentId, name, depth) AS (
           SELECT c.collectionID, NULL, c.collectionName, 0 FROM collections c
             JOIN libraries l ON l.libraryID = c.libraryID AND l.type = 'user'
             WHERE c.parentCollectionID IS NULL
               AND c.collectionID NOT IN (SELECT collectionID FROM deletedCollections)
           UNION ALL
           SELECT c.collectionID, tree.id, c.collectionName, depth + 1 FROM collections c
             JOIN tree ON tree.id = c.parentCollectionID
             WHERE c.collectionID NOT IN (SELECT collectionID FROM deletedCollections))
         SELECT id, parentId, name FROM tree ORDER BY depth, name`
      )
      .all() as ZoteroCollection[]
  }

  /** "storage:paper.pdf" is Zotero's own copy. Anything else links to a file elsewhere. */
  private pathOf(key: string, path: string): string {
    if (path.startsWith('storage:')) return join(this.folder, 'storage', key, path.slice(8))
    return isAbsolute(path) ? path : join(this.folder, path.replace(/^attachments:/, ''))
  }

  private grouped<T extends object>(sql: string): Map<number, T[]> {
    const rows = this.db.prepare(sql).all() as (T & { itemId: number })[]
    return Map.groupBy(rows, ({ itemId }) => itemId)
  }
}

function toAnnotation(row: AnnotationRow, tags: string[]): ZoteroAnnotation | null {
  const type = ANNOTATION_TYPES[row.type]
  const position = JSON.parse(row.position) as { pageIndex?: number; rects?: PdfRect[] }
  // EPUBs and web pages have other positions.
  if (!type || position.pageIndex === undefined) return null
  return {
    type,
    text: row.text?.trim() ?? '',
    comment: plainComment(row.comment),
    color: row.color?.toLowerCase() ?? '',
    page: position.pageIndex + 1,
    rects: position.rects ?? [],
    offset: Number(row.sortIndex.split('|')[1]) || 0,
    tags
  }
}

/** Comments may hold simple formatting, such as <i>. */
const plainComment = (comment: string | null): string =>
  comment?.replace(/<\/?(b|i|sub|sup|span)\b[^>]*>/g, '').trim() ?? ''
