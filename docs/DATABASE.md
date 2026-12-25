# Database model

One SQLite file (`library.db`, WAL mode) in Local AppData. The schema changes only through numbered
migrations in `src/main/db/migrations/`.

## Three groups of tables

| Group         | Tables                                                         | Written by              | Undoable    | In backups                                     |
| ------------- | -------------------------------------------------------------- | ----------------------- | ----------- | ---------------------------------------------- |
| **User data** | papers, highlights, notes, tags and everything else you create | Commands only           | Yes         | Yes                                            |
| **App state** | `settings`, `sittings`, `reading_positions`, `jobs`            | Small stores            | No          | `settings`, `sittings` and `reading_positions` |
| **Derived**   | `page_texts`, `search_docs`, the FTS5 indexes                  | Import and SQL triggers | No, rebuilt | No                                             |

App state is separate on purpose: Ctrl+Z should take back a deleted highlight, not a scroll position.

Every user table has a UUID `id`, `created_at`, `updated_at` and `deleted_at`. Deleting sets
`deleted_at`. Related rows stay untouched and are hidden because their parent is deleted, so restoring
the parent brings everything back exactly as it was.

## Papers and people

```mermaid
erDiagram
  papers ||--o{ files : "has versions"
  papers ||--o{ paper_authors : "ordered by position"
  people ||--o{ paper_authors : "writes"
  venues ||--o{ papers : "publishes"
  papers ||--o{ field_sources : "provenance and locks"
  papers ||--o{ metadata_records : "raw lookups"
  papers ||--o{ read_throughs : "is read in"
  read_throughs ||--o{ sittings : "logs"
  files ||--o{ page_texts : "text per page"
  files ||--o| reading_positions : "last place"

  papers {
    text id PK
    text title
    integer year
    text venue_id FK
    text doi
    text arxiv_id
    text status "inbox to set_aside"
    text metadata_state "pending, found, needs_review, not_found, kept_empty, unavailable"
    text author_order "contribution, alphabetical, unknown"
    boolean keep_copy
  }
  files {
    text id PK
    text paper_id FK "null for unsorted notes"
    text kind "paper or notes"
    text sha256
    text fingerprint "hash of normalized first pages"
    text file_name "relative to the library folder"
    boolean is_primary
    boolean has_text
  }
  paper_authors {
    text paper_id FK
    text person_id FK
    integer position
    text printed_name
    text affiliation
  }
  field_sources {
    text paper_id FK
    text field
    text source
    text fetched_at
    boolean locked
  }
  read_throughs {
    text paper_id FK
    integer number
    text purpose
    text finished_at
    text takeaway
  }
```

A paper is a _work_. It can hold several files (arXiv v1, the journal version), and notes belong to
the work, not to one PDF.

## Highlights and notes

```mermaid
erDiagram
  papers ||--o{ highlights : "contains"
  files ||--o{ highlights : "anchored in"
  read_throughs ||--o{ highlights : "layer"
  highlight_kinds ||--o{ highlights : "classifies"
  papers ||--o{ notes : "has"
  projects ||--o{ notes : "has"
  files ||--o{ clips : "handwriting cut from"
  clips ||--o{ clip_placements : "filed in"
  highlights ||--o{ clip_placements : "receives"
  link_types ||--o{ links : "types"

  highlights {
    text id PK
    text paper_id FK
    text file_id FK
    text read_through_id FK
    text kind_id FK
    text type "text or area"
    json anchors "page, start, end, rects per page"
    text quote_exact
    text quote_prefix
    text quote_suffix
    text reason
    text anchor_state "attached, moved, orphan"
    text question_status "open, answered, dropped"
    text answer
  }
  links {
    text type_id FK
    text from_type "paper or highlight"
    text from_id
    text to_type
    text to_id
    text note
  }
  clips {
    text file_id FK
    integer page
    json rect
    text transcription
  }
```

A highlight keeps three independent anchors: **geometry** (rects in PDF points), **text position**
(offsets in the page text) and **text quote** (the words plus 32 characters of context on each side).
Geometry draws it, and the quote finds it again in another copy.

## Organizing

```mermaid
erDiagram
  projects ||--o{ project_papers : ""
  papers ||--o{ project_papers : "role, note"
  collections ||--o{ collections : "nests"
  collections ||--o{ collection_papers : ""
  papers ||--o{ collection_papers : ""
  tags ||--o{ paper_tags : ""
  papers ||--o{ paper_tags : ""
  tags ||--o{ highlight_tags : ""
  highlights ||--o{ highlight_tags : ""
  custom_fields ||--o{ custom_values : ""
  papers ||--o{ custom_values : "value, cited highlight"
```

`saved_searches`, `matrices` and `report_templates` stand alone and store their definition as JSON or text.

## Undo log

```mermaid
erDiagram
  op_log ||--o{ op_log_rows : "touches"
  op_log {
    integer seq PK
    text command
    text label "shown in the Edit menu"
    json changes "row diffs: before and after"
    text state "applied, undone, discarded"
  }
  op_log_rows {
    integer seq FK
    text table_name
    text row_id
  }
```

Every command writes one `op_log` row in the same transaction as its changes. `op_log_rows` indexes
the log by entity, which gives each item its history.

## Search

- `page_texts` holds the text of each PDF page, indexed by `page_texts_fts`.
- `search_docs` holds what you wrote or would look up (titles, authors, highlights, reasons, notes,
  handwriting), indexed by `search_docs_fts`. SQL triggers keep it in step, including on undo.
- Both use `unicode61 remove_diacritics 2`, so `analisis` finds _análisis_, and index the first 2 to 4 letters of words, so results appear while typing.
- `page_terms` and `doc_terms` list the words in the indexes. Typo correction reads them.
- Filters and their counts are described in [decision 0008](decisions/0008-search-and-filters.md).
