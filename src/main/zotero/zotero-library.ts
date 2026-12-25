import type { PdfRect } from '../../shared/entities'

/** The part of a Zotero library that Whylight understands. */
export interface ZoteroLibrary {
  items: ZoteroItem[]
  /** Parents come before the collections inside them. */
  collections: ZoteroCollection[]
}

export interface ZoteroCollection {
  id: number
  parentId: number | null
  name: string
}

export interface ZoteroItem {
  key: string
  /** Such as journalArticle. */
  type: string
  fields: Partial<Record<string, string>>
  creators: ZoteroCreator[]
  tags: string[]
  collectionIds: number[]
  /** HTML. */
  notes: string[]
  pdfs: ZoteroPdf[]
}

export interface ZoteroCreator {
  role: string
  firstName: string
  lastName: string
}

export interface ZoteroPdf {
  path: string
  exists: boolean
  annotations: ZoteroAnnotation[]
}

export type ZoteroAnnotationType = 'highlight' | 'note' | 'image' | 'drawing'

export interface ZoteroAnnotation {
  type: ZoteroAnnotationType
  text: string
  comment: string
  color: string
  page: number
  /** In PDF points, like Whylight's. */
  rects: PdfRect[]
  /** Roughly how many characters come before it on the page. */
  offset: number
  tags: string[]
}
