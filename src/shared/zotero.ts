/** What a Zotero data folder holds, before anything is imported. */
export interface ZoteroPreview {
  folder: string
  papers: number
  /** Papers whose PDF Zotero doesn't have on this computer. */
  withoutPdf: number
  collections: number
  notes: number
  highlights: number
  /** Pen drawings, which Whylight can't show. */
  drawings: number
  colors: ZoteroColor[]
}

export interface ZoteroColor {
  /** Such as #ffd400. */
  color: string
  count: number
  /** The kind of highlight it becomes unless the user picks another. */
  kindId: string
}

/** Kinds of highlight by Zotero color. */
export type ZoteroKinds = Record<string, string>

export interface ZoteroResult {
  added: number
  /** Papers that were in the library already. They get what is missing. */
  updated: number
  highlights: number
  /** Highlights whose words aren't in the PDF's text, saved as an area with the words beside it. */
  asAreas: number
  /** Highlights in PDFs that differ from the one in the library. */
  leftOut: number
  problems: { title: string; message: string }[]
}
