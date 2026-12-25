import BetterSqlite3 from 'better-sqlite3'
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fixture } from './pdf'

type Fields = Record<string, string>

interface AnnotationInput {
  type?: number
  text?: string
  comment?: string
  color?: string
  page?: number
  rects?: number[][]
  offset?: number
  tags?: string[]
}

/** The tables of Zotero 7 that matter here, with its own names and types. */
const SCHEMA = `
  CREATE TABLE libraries (libraryID INTEGER PRIMARY KEY, type TEXT NOT NULL);
  CREATE TABLE itemTypes (itemTypeID INTEGER PRIMARY KEY, typeName TEXT);
  CREATE TABLE items (itemID INTEGER PRIMARY KEY, itemTypeID INT NOT NULL,
    dateAdded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, libraryID INT NOT NULL, key TEXT NOT NULL);
  CREATE TABLE fieldsCombined (fieldID INTEGER PRIMARY KEY, fieldName TEXT NOT NULL UNIQUE);
  CREATE TABLE itemDataValues (valueID INTEGER PRIMARY KEY, value UNIQUE);
  CREATE TABLE itemData (itemID INT, fieldID INT, valueID, PRIMARY KEY (itemID, fieldID));
  CREATE TABLE creators (creatorID INTEGER PRIMARY KEY, firstName TEXT, lastName TEXT, fieldMode INT);
  CREATE TABLE creatorTypes (creatorTypeID INTEGER PRIMARY KEY, creatorType TEXT);
  CREATE TABLE itemCreators (itemID INT, creatorID INT, creatorTypeID INT, orderIndex INT);
  CREATE TABLE itemAttachments (itemID INTEGER PRIMARY KEY, parentItemID INT, linkMode INT,
    contentType TEXT, path TEXT);
  CREATE TABLE itemAnnotations (itemID INTEGER PRIMARY KEY, parentItemID INT NOT NULL,
    type INTEGER NOT NULL, authorName TEXT, text TEXT, comment TEXT, color TEXT, pageLabel TEXT,
    sortIndex TEXT NOT NULL, position TEXT NOT NULL, isExternal INT NOT NULL);
  CREATE TABLE itemNotes (itemID INTEGER PRIMARY KEY, parentItemID INT, note TEXT, title TEXT);
  CREATE TABLE tags (tagID INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE itemTags (itemID INT, tagID INT, type INT NOT NULL, PRIMARY KEY (itemID, tagID));
  CREATE TABLE collections (collectionID INTEGER PRIMARY KEY, collectionName TEXT NOT NULL,
    parentCollectionID INT DEFAULT NULL, libraryID INT NOT NULL);
  CREATE TABLE collectionItems (collectionID INT, itemID INT, orderIndex INT NOT NULL DEFAULT 0);
  CREATE TABLE deletedItems (itemID INTEGER PRIMARY KEY, dateDeleted DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE deletedCollections (collectionID INTEGER PRIMARY KEY);
  INSERT INTO libraries VALUES (1, 'user'), (2, 'group');
  INSERT INTO creatorTypes VALUES (10, 'author'), (12, 'editor');`

/** Writes a Zotero data folder like Zotero itself would. */
export class FakeZotero {
  private readonly db: BetterSqlite3.Database
  private keys = 0

  constructor(readonly folder: string) {
    this.db = new BetterSqlite3(join(folder, 'zotero.sqlite'))
    this.db.exec(SCHEMA)
  }

  close(): void {
    this.db.close()
  }

  item(type: string, fields: Fields = {}, { library = 1 } = {}): number {
    const typeId = this.idOf('itemTypes', 'itemTypeID', 'typeName', type)
    const id = this.insert('items', {
      itemTypeID: typeId,
      libraryID: library,
      key: `KEY${String(++this.keys).padStart(5, '0')}`
    })
    for (const [name, value] of Object.entries(fields)) {
      const fieldID = this.idOf('fieldsCombined', 'fieldID', 'fieldName', name)
      const valueID = this.idOf('itemDataValues', 'valueID', 'value', value)
      this.insert('itemData', { itemID: id, fieldID, valueID })
    }
    return id
  }

  authors(itemID: number, ...names: [string, string][]): void {
    names.forEach(([firstName, lastName], orderIndex) => {
      const creatorID = this.insert('creators', { firstName, lastName, fieldMode: 0 })
      this.insert('itemCreators', { itemID, creatorID, creatorTypeID: 10, orderIndex })
    })
  }

  /** `isThere: false` is a PDF that Zotero has not downloaded to this computer. */
  pdf(parentItemID: number | null, name: string, { isThere = true } = {}): number {
    const itemID = this.item('attachment')
    this.insert('itemAttachments', {
      itemID,
      parentItemID,
      linkMode: 0,
      contentType: 'application/pdf',
      path: `storage:${name}`
    })
    if (isThere) {
      const key = this.db.prepare('SELECT key FROM items WHERE itemID = ?').pluck().get(itemID)
      const folder = join(this.folder, 'storage', String(key))
      mkdirSync(folder, { recursive: true })
      copyFileSync(fixture(name), join(folder, name))
    }
    return itemID
  }

  annotate(parentItemID: number, input: AnnotationInput): number {
    const { type = 1, page = 1, rects = [], offset = 0, tags = [], ...rest } = input
    const itemID = this.item('annotation')
    const position = type === 4 ? { paths: [[1, 2]], width: 2 } : { rects }
    this.insert('itemAnnotations', {
      color: '#ffd400',
      text: null,
      comment: null,
      ...rest,
      itemID,
      parentItemID,
      type,
      sortIndex: `${String(page - 1).padStart(5, '0')}|${String(offset).padStart(6, '0')}|00100`,
      position: JSON.stringify({ pageIndex: page - 1, ...position }),
      isExternal: 0
    })
    for (const tag of tags) this.tag(itemID, tag)
    return itemID
  }

  note(parentItemID: number, note: string): void {
    this.insert('itemNotes', { itemID: this.item('note'), parentItemID, note })
  }

  tag(itemID: number, name: string, { isAutomatic = false } = {}): void {
    const tagID = this.idOf('tags', 'tagID', 'name', name)
    this.insert('itemTags', { itemID, tagID, type: Number(isAutomatic) })
  }

  collection(
    collectionName: string,
    parentCollectionID: number | null,
    ...items: number[]
  ): number {
    const collectionID = this.insert('collections', {
      collectionName,
      parentCollectionID,
      libraryID: 1
    })
    for (const itemID of items) this.insert('collectionItems', { collectionID, itemID })
    return collectionID
  }

  trash(itemID: number): void {
    this.insert('deletedItems', { itemID })
  }

  private idOf(table: string, id: string, column: string, value: string): number {
    const known = this.db.prepare(`SELECT ${id} FROM ${table} WHERE ${column} = ?`).pluck()
    return (known.get(value) as number | undefined) ?? this.insert(table, { [column]: value })
  }

  private insert(table: string, row: Record<string, string | number | null>): number {
    const columns = Object.keys(row)
    const { lastInsertRowid } = this.db
      .prepare(`INSERT INTO ${table} (${columns}) VALUES (${columns.map(() => '?')})`)
      .run(...Object.values(row))
    return Number(lastInsertRowid)
  }
}
