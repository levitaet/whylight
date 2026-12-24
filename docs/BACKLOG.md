# Whylight backlog

Generated from the Trello board export by `scripts/trello-to-backlog.mjs` on 2026-11-27.
Do not edit by hand: change the board, export it again and re-run the script.

## 0 · Planning & setup

### SPIKE-01 Try Zotero for an hour

Labels: Spike, Must

Use Zotero on 3 real papers and write down exactly what it fails to do for you. That list tells you what Whylight must do best.

**Tasks**

- [ ] Import 3 papers
- [ ] Highlight and annotate one fully
- [ ] Write the 'Zotero fails at' list in docs/NOTES.md

### SPIKE-02 pdf.js text layer and selection prototype

Labels: Spike, Must

Prove that you can render a page in the renderer, select text and get page number, character offsets and rectangles. This is the riskiest technical part.

**Tasks**

- [ ] Render one page with the pdf.js text layer
- [ ] Log the selection's text, page, offsets and rects
- [ ] Try a two-column paper and a scanned paper

### SPIKE-03 better-sqlite3 in Electron on Windows

Labels: Spike, Must

Native module rebuild for Electron. Confirm FTS5 is available.

**Tasks**

- [ ] Install better-sqlite3 and rebuild for Electron
- [ ] Open a DB in AppData from the main process
- [ ] Create an FTS5 table and run a MATCH query
- [ ] Check npm run dist:win still packages it

### TASK-01 Repo housekeeping

Labels: Must, Task

**Tasks**

- [ ] README: what it is, status, how to run
- [ ] MIT LICENSE
- [ ] docs/SPEC.md (Marginalia → Whylight, personal examples removed)
- [ ] CONTRIBUTING.md (short)
- [ ] Issue templates: bug and feature
- [ ] Add topics and description on GitHub

### TASK-02 CI on GitHub Actions

Labels: Must, Task, Testing

**Tasks**

- [ ] Workflow on push and PR: npm ci, lint, typecheck, test, build
- [ ] Run on windows-latest
- [ ] Status badge in README

### TASK-03 Project structure and architecture rules

Labels: Must, Task

Write the five day-one rules into docs/ARCHITECTURE.md: all writes go through commands; metadata sources behind one adapter; DB, importers and exporters have no UI code; long jobs run in background workers; backup round trip has an automated test.

**Tasks**

- [ ] Folders: src/main/db, src/main/commands, src/main/metadata, src/main/backup, src/shared/types
- [ ] Typed IPC between preload and renderer
- [ ] docs/ARCHITECTURE.md
- [ ] docs/decisions/ for short decision records

### TASK-04 Database schema v1

Labels: Must, Task

UUID ids, created_at / updated_at, soft delete (deleted_at) on every table.

**Tasks**

- [ ] papers, files, people, paper_authors (ordered), venues
- [ ] highlights (3 selectors), notes, read_throughs, sittings
- [ ] projects, collections, tags and join tables, custom_fields
- [ ] links, op_log, settings
- [ ] Migration runner with schema_version
- [ ] ER diagram in docs/

### TASK-05 Test setup

Labels: Must, Task, Testing

**Tasks**

- [ ] Vitest for main and shared code
- [ ] In-memory SQLite test helper
- [ ] Fixture folder with 5 sample open-access PDFs (arXiv)
- [ ] Playwright for Electron: one smoke test

### TASK-06 App shell and navigation

Labels: Must, Task

**Tasks**

- [ ] Layout: sidebar, main view, right panel
- [ ] Routes: Library, Reader, Search, Projects, Settings
- [ ] Light and dark theme
- [ ] Keyboard shortcut registry

## 1 · Core loop

### US-01 Import PDFs

Labels: Must, Story

As a reader, I want to drag PDFs into Whylight so that my papers are in one library.

**Acceptance criteria**

- [ ] Drag and drop one or many PDFs, or use a file picker
- [ ] The PDF is copied into the Whylight library folder (original untouched)
- [ ] Content hash and text fingerprint are stored
- [ ] Importing the same file twice says it's already in the library
- [ ] Import is undoable

**Tasks**

- [ ] Library folder in Documents\Whylight (configurable)
- [ ] Hash (SHA-256) and fingerprint (normalized first-pages text)
- [ ] Import command
- [ ] Progress toast for big batches

### US-02 Library view

Labels: Must, Story

As a reader, I want to see all my papers in a list so that I can open one quickly.

**Acceptance criteria**

- [ ] Shows title (or file name), authors, year, date added, highlight count
- [ ] Sort by any column
- [ ] Quick filter box
- [ ] Double click opens the reader

**Tasks**

- [ ] Virtualized table component
- [ ] Paper query API over IPC

### US-03 Read a PDF

Labels: Must, Story

As a reader, I want a comfortable PDF reader so that I can read inside the app.

**Acceptance criteria**

- [ ] Pages render sharp at any zoom
- [ ] Scroll, zoom, fit width, go to page
- [ ] Find in document (Ctrl+F)
- [ ] Reopening a paper returns to the last position
- [ ] Outline / table of contents when the PDF has one

**Tasks**

- [ ] pdf.js viewer component with text layer
- [ ] Lazy page rendering
- [ ] Save position per paper

### US-04 Highlight with a reason

Labels: Must, Story

As a reader, I want to highlight text and write why it matters so that I remember my thinking later.

**Acceptance criteria**

- [ ] Select text, press a key or click, and a highlight appears
- [ ] A reason field opens right away; empty reasons are allowed
- [ ] Highlights store geometry, text position and text quote with prefix and suffix
- [ ] Highlights show in the margin list beside the page
- [ ] Clicking a highlight in the list scrolls to it

**Tasks**

- [ ] Selection → selectors function with unit tests
- [ ] Highlight overlay layer
- [ ] Side panel list
- [ ] Create-highlight command

### US-05 Edit and delete highlights

Labels: Must, Story

As a reader, I want to change or remove highlights so that my notes stay accurate.

**Acceptance criteria**

- [ ] Edit the reason, color and kind
- [ ] Extend or shrink the highlighted range
- [ ] Delete is a soft delete and is undoable
- [ ] Trash view lists deleted items and restores them

**Tasks**

- [ ] Edit and delete commands
- [ ] Trash view

### US-06 Undo and redo everything

Labels: Must, Story

As a reader, I want Ctrl+Z to undo any change so that I'm never afraid to edit.

**Acceptance criteria**

- [ ] Every write (import, highlight, edit, delete, tag, move) can be undone
- [ ] Ctrl+Z / Ctrl+Y work anywhere in the app
- [ ] Undo history survives an app restart
- [ ] An Edit menu shows what the next undo will do

**Tasks**

- [ ] Command interface: apply() and revert()
- [ ] op_log table in the same transaction as the change
- [ ] Global undo stack
- [ ] Test: every command applied then reverted leaves the DB identical

### US-07 Item history

Labels: Story, Nice to have

As a reader, I want to see the past versions of a highlight or note so that I can bring back an older wording.

**Acceptance criteria**

- [ ] History panel lists changes with dates
- [ ] Restore an old version (itself undoable)

**Tasks**

- [ ] Query op_log by entity id
- [ ] History panel UI

### US-08 Export a .whylight backup

Labels: Must, Story

As a reader, I want to back up all my notes without the PDFs so that backups are small and safe.

**Acceptance criteria**

- [ ] One click creates a .whylight file (zip of JSONL + manifest)
- [ ] PDFs are excluded by default
- [ ] PDF modes: Marked only / All / None
- [ ] Papers marked 'Keep a copy' (e.g. paywalled) are included in Marked only
- [ ] Handwritten-note PDFs are always included
- [ ] Manifest lists app version, schema version, counts and file hashes

**Tasks**

- [ ] Exporter (no UI code)
- [ ] Keep-a-copy flag on papers
- [ ] Backup settings page
- [ ] Scheduled automatic backup

### US-09 Restore from a backup

Labels: Must, Story

As a reader, I want to restore a backup on a new or wiped computer so that I never lose my work.

**Acceptance criteria**

- [ ] Replace restore shows a preview (counts) before applying
- [ ] The current library is backed up automatically before replacing
- [ ] Papers whose PDF is missing appear as 'PDF needed'

**Tasks**

- [ ] Importer with schema version checks
- [ ] Restore preview dialog
- [ ] Round-trip test: export, wipe, restore, compare

### US-10 Re-link a different copy of the same paper

Labels: Must, Story

As a reader, I want to drop in a PDF I downloaded elsewhere so that my old highlights attach to it.

**Acceptance criteria**

- [ ] Matching order: exact hash, then text fingerprint, then DOI/arXiv id
- [ ] Highlights re-anchor using the text quote when geometry differs
- [ ] A summary shows how many highlights attached, moved or became orphans
- [ ] Ambiguous matches ask you to confirm

**Tasks**

- [ ] Matcher with tests on two versions of the same arXiv paper
- [ ] Re-anchoring with fuzzy quote search
- [ ] Relink dialog

### US-11 Orphaned highlights

Labels: Must, Story

As a reader, I want highlights that can't be placed to stay safe so that nothing is silently lost.

**Acceptance criteria**

- [ ] Orphans are never deleted automatically
- [ ] Orphans panel shows their text and reason
- [ ] Re-attach an orphan by selecting new text

**Tasks**

- [ ] Orphan status on highlights
- [ ] Orphans panel
- [ ] Re-attach command

### GATE-1 Read 5 real papers in Whylight

Labels: Gate

Use Whylight for a week instead of anything else. Write down what annoyed you and reorder the backlog before Phase 2.

**Gate checks**

- [ ] 5 papers read with highlights and reasons
- [ ] One backup restored on a clean profile
- [ ] Annoyance list written
- [ ] Backlog reordered

## 2 · Metadata

### US-12 Detect DOI and arXiv IDs

Labels: Must, Story

As a reader, I want Whylight to find a paper's identifier by itself so that I don't type metadata.

**Acceptance criteria**

- [ ] Finds DOIs in PDF metadata and the first pages
- [ ] Finds arXiv old and new id formats, with version
- [ ] Prefers ids from page 1 over ids in references

**Tasks**

- [ ] Regex module with tests
- [ ] Run on import

### US-13 Fetch metadata from open sources

Labels: Must, Story

As a reader, I want title, authors, venue and year filled in from free sources so that my library is tidy.

**Acceptance criteria**

- [ ] Crossref, arXiv, DBLP, OpenAlex and Semantic Scholar behind one adapter interface
- [ ] Rate limits respected (arXiv 1 request every 3 s; Crossref polite pool with mailto)
- [ ] Works offline: lookups queue and retry later
- [ ] Each field records which source it came from

**Tasks**

- [ ] Adapter interface: lookup(id), search(title)
- [ ] One adapter per source with recorded-response tests
- [ ] Merge rules when sources disagree
- [ ] Settings: contact email, OpenAlex key

### US-14 Match by title when there's no id

Labels: Must, Story

As a reader, I want Whylight to search by title so that papers without a DOI still get metadata.

**Acceptance criteria**

- [ ] Extracts a candidate title from the first page
- [ ] Shows the top candidates with a score
- [ ] Auto-accepts only above a safe threshold

**Tasks**

- [ ] Title extraction heuristic (largest font on page 1)
- [ ] Candidate scoring with tests
- [ ] Pick-a-match dialog

### US-15 'Metadata not found' fallback

Labels: Must, Story

As a reader, I want a clear choice when nothing is found so that I'm not stuck.

**Acceptance criteria**

- [ ] Message: metadata not found, with 'Add manually' and 'Keep empty'
- [ ] Keep empty leaves fields blank, not guessed
- [ ] Retry later is possible from the paper page

**Tasks**

- [ ] Fallback dialog
- [ ] Needs-metadata filter in the library

### US-16 Edit metadata and lock fields

Labels: Must, Story

As a reader, I want my manual edits to stick so that a later lookup never overwrites them.

**Acceptance criteria**

- [ ] Every field is editable
- [ ] Edited fields are locked and show a lock icon
- [ ] Provenance tooltip: source and date
- [ ] Unlock to allow refresh

**Tasks**

- [ ] Field provenance table
- [ ] Metadata editor form

### US-17 Ordered authors and author-order convention

Labels: Must, Story

As a reader, I want authors kept in exact order with the field's convention noted so that I read credit correctly.

**Acceptance criteria**

- [ ] Author order is preserved and can be reordered by dragging
- [ ] Convention per paper: contribution / alphabetical / unknown
- [ ] Defaults suggested by venue (e.g. theory venues alphabetical)

**Tasks**

- [ ] paper_authors with position
- [ ] Reorder command
- [ ] Convention field and badge

### US-18 Author profiles

Labels: Must, Story

As a reader, I want a page per author so that I see everything I've read by them.

**Acceptance criteria**

- [ ] Lists their papers in my library with position in each author list
- [ ] Affiliation, links (ORCID, DBLP, homepage), my notes
- [ ] Merge duplicate people (undoable)

**Tasks**

- [ ] Person entity and dedupe by ORCID / DBLP id
- [ ] Profile page
- [ ] Merge command

### US-19 Venue profiles

Labels: Story, Nice to have

As a reader, I want a page per venue so that I can judge where a paper was published.

**Acceptance criteria**

- [ ] Venue name, type (conference / journal / preprint), my papers from it
- [ ] My own notes about the venue

**Tasks**

- [ ] Venue entity and normalization
- [ ] Venue page

### US-20 Optional context card

Labels: Story, Nice to have

As a reader, I want a small card about why I'm reading a paper so that I remember where it came from.

**Acceptance criteria**

- [ ] Free fields: how I found it, recommended by, why now
- [ ] Fully optional and hidden when empty

**Tasks**

- [ ] Context fields
- [ ] Card UI on the paper page

### US-21 Background job queue

Labels: Must, Story

As a reader, I want slow work to happen in the background so that the app never freezes.

**Acceptance criteria**

- [ ] Lookups, indexing and backups run off the UI thread
- [ ] Queue panel shows pending, running and failed jobs
- [ ] Failed jobs can be retried

**Tasks**

- [ ] Worker thread / utility process
- [ ] Job table and queue panel

### GATE-2 Metadata on 20 real papers

Labels: Gate

Import 20 papers you actually read and count manual fixes. Fix the worst source before Phase 3.

**Gate checks**

- [ ] 20 papers imported
- [ ] Manual fixes counted per source
- [ ] Worst case fixed or documented

## 3 · Organize & search

### US-22 Full-text search

Labels: Must, Story

As a reader, I want to search everything I've read and written so that I can find an idea in seconds.

**Acceptance criteria**

- [ ] Searches paper text, titles, authors, highlights, reasons and notes
- [ ] Results grouped by paper with snippets
- [ ] Clicking a result opens the exact spot
- [ ] Results in under 300 ms on 500 papers

**Tasks**

- [ ] FTS5 tables and triggers
- [ ] Indexing job for paper text
- [ ] Search page
- [ ] Benchmark test

### US-23 Rummage with filters

Labels: Must, Story

As a reader, I want to browse by kind, tag, project, author, year and reading so that I can rummage without a query.

**Acceptance criteria**

- [ ] Filters combine (AND) and show counts
- [ ] Saved searches
- [ ] Random highlight button for serendipity

**Tasks**

- [ ] Filter query builder
- [ ] Saved searches table
- [ ] Facet sidebar

### US-24 Projects

Labels: Must, Story

As a reader, I want to group papers into projects so that each piece of research has its own space.

**Acceptance criteria**

- [ ] A paper can be in many projects
- [ ] Project page lists papers, highlights and open questions
- [ ] Archive a project

**Tasks**

- [ ] Project entity and join table
- [ ] Project page

### US-25 Collections, tags and custom fields

Labels: Must, Story

As a reader, I want several ways to categorize so that one paper can live in many places.

**Acceptance criteria**

- [ ] Nested collections
- [ ] Tags on papers and on highlights
- [ ] Custom fields: text, number, date, single and multi select
- [ ] Bulk add/remove for selected papers (undoable as one step)

**Tasks**

- [ ] Entities and join tables
- [ ] Tag picker
- [ ] Custom field editor
- [ ] Bulk command grouping

### US-26 Highlight kinds with icons

Labels: Must, Story

As a reader, I want to mark what a highlight is (claim, method, question, definition, ...) so that I can filter by purpose.

**Acceptance criteria**

- [ ] Nine kinds, each with an icon, color and badge
- [ ] The prompt is a faint, editable hint inside the one reason field, not a label above it
- [ ] Kind can be changed later
- [ ] Keyboard shortcut per kind

**Tasks**

- [ ] Kind definitions in settings
- [ ] Icons
- [ ] Hint placeholder text

### US-27 Answer questions

Labels: Must, Story

As a reader, I want to mark a question highlight as answered and link the answer so that I see what's still open.

**Acceptance criteria**

- [ ] Question highlights show open / answered
- [ ] Answer can be text, another highlight or another paper
- [ ] Open questions list per project

**Tasks**

- [ ] Answer fields and link
- [ ] Open questions view

### US-28 Read-throughs

Labels: Must, Story

As a reader, I want each reading of a paper to be its own layer so that new highlights stay separate from old ones.

**Acceptance criteria**

- [ ] Start a new read-through with an optional purpose
- [ ] Old layers are visible but faded; toggle each layer
- [ ] New highlights go to the current read-through
- [ ] Compare two read-throughs

**Tasks**

- [ ] read_throughs entity and highlight FK
- [ ] Layer toggle UI

### US-29 Log reading sittings

Labels: Story, Nice to have

As a reader, I want my reading sessions logged so that I see when and how long I read each paper.

**Acceptance criteria**

- [ ] A sitting starts when the reader opens and ends after idle time
- [ ] Shows date, duration, pages covered
- [ ] Reading status: to read / reading / read / revisit

**Tasks**

- [ ] Sittings table
- [ ] Idle detection
- [ ] Reading timeline on the paper page

### GATE-3 Find any highlight in under 30 seconds

Labels: Gate

Pick 10 things you remember reading and time how long it takes to find each.

**Gate checks**

- [ ] 10 lookups timed
- [ ] All under 30 s, or the slow ones fixed

## 4 · Research tools

### US-30 Typed links

Labels: Must, Story

As a researcher, I want to link papers and highlights with a type so that I can map how ideas connect.

**Acceptance criteria**

- [ ] Types: extends, contradicts, uses method of, answers, same idea as, cites (editable list)
- [ ] Links show on both ends
- [ ] Simple graph view per project

**Tasks**

- [ ] links table
- [ ] Link picker
- [ ] Graph view

### US-31 Comparison matrix

Labels: Must, Story

As a researcher, I want papers as rows and my fields as columns so that I can compare a literature at a glance.

**Acceptance criteria**

- [ ] Pick papers (project, collection or search) and columns (custom fields, metadata)
- [ ] Edit cells in place
- [ ] Cells can cite a highlight
- [ ] Export to CSV

**Tasks**

- [ ] Matrix view
- [ ] Saved matrices
- [ ] CSV exporter

### US-32 Paper report

Labels: Must, Story

As a researcher, I want to turn a paper's highlights into a report so that I can share or study it.

**Acceptance criteria**

- [ ] Template groups highlights by kind with reasons
- [ ] Editable templates
- [ ] Export to Markdown and PDF
- [ ] Optionally append the highlighted PDF at the end

**Tasks**

- [ ] Template engine
- [ ] Markdown exporter
- [ ] PDF exporter with burned-in highlights

### US-33 Export citations

Labels: Story, Nice to have

As a researcher, I want BibTeX for a paper or project so that I can cite from LaTeX.

**Acceptance criteria**

- [ ] Copy BibTeX for one paper
- [ ] Export .bib for a project
- [ ] Stable citation keys

**Tasks**

- [ ] BibTeX generator with tests

### US-34 Import handwritten notes from the iPad

Labels: Must, Story

As a reader, I want to import a Goodnotes PDF of my notes for a paper so that my handwriting lives with the paper.

**Acceptance criteria**

- [ ] Attach a notes PDF to a paper
- [ ] Detects whether it has a text layer (Goodnotes handwriting recognition)
- [ ] Recognized text is searchable
- [ ] Notes PDFs are always included in backups

**Tasks**

- [ ] Notes attachment type
- [ ] Text layer detection
- [ ] Index recognized text

### US-35 File handwritten clips

Labels: Must, Story

As a reader, I want to cut parts of my handwritten notes and attach them to highlights or an extra notes section so that they're organized.

**Acceptance criteria**

- [ ] Draw a box on a notes page to make a clip
- [ ] Attach a clip to a highlight or to 'Extra notes'
- [ ] Clips show as images with their recognized text

**Tasks**

- [ ] Clip entity (page, rect)
- [ ] Clip tool UI
- [ ] Render clip thumbnails

### US-36 Search hint for handwritten notes

Labels: Must, Story

As a reader, I want a gentle note when search finds little so that I remember handwriting transcripts can be imperfect.

**Acceptance criteria**

- [ ] Shows only when results are few and handwritten notes exist
- [ ] Offers to open the notes PDFs to look by eye

**Tasks**

- [ ] Hint component
- [ ] Copywriting

### GATE-4 Write one real literature review with Whylight

Labels: Gate

Use projects, the matrix and reports for a real review or related-work section.

**Gate checks**

- [ ] Review written
- [ ] Pain points listed
- [ ] Backlog reordered

## 5 · Extras & release

### US-37 Merge restore

Labels: Story, Nice to have

As a reader with two computers, I want to merge a backup into my library so that I can work on both.

**Acceptance criteria**

- [ ] Combines by id and newest updated_at
- [ ] Conflicts listed for me to settle
- [ ] Merge is undoable as one step

**Tasks**

- [ ] Merge algorithm with tests
- [ ] Conflict resolution UI

### US-38 Backups to a Google Drive folder

Labels: Story, Nice to have

As a reader, I want automatic backups saved in my Google Drive folder so that they're off my computer.

**Acceptance criteria**

- [ ] Pick any folder (e.g. the Drive for desktop folder) as backup target
- [ ] Keeps the last N backups
- [ ] Warns if you point the live database at a synced folder

**Tasks**

- [ ] Backup target setting
- [ ] Rotation

### US-39 Optional GROBID

Labels: Story, Nice to have

As a reader, I want better extraction for hard PDFs when I run GROBID so that fewer papers need manual metadata.

**Acceptance criteria**

- [ ] Off by default
- [ ] Settings field for the GROBID URL with a connection test
- [ ] Used only after the free lookups fail

**Tasks**

- [ ] GROBID adapter
- [ ] Docker instructions in docs

### TASK-07 Windows installer and releases

Labels: Must, Task

**Tasks**

- [ ] electron-builder NSIS installer
- [ ] App icon
- [ ] GitHub Actions release on tag
- [ ] CHANGELOG.md
- [ ] v0.1.0 release after Gate 1

### TASK-08 Settings and onboarding

Labels: Nice to have, Task

**Tasks**

- [ ] First-run screen: library folder, backup folder, contact email
- [ ] Settings page
- [ ] Keyboard shortcuts page

### TASK-09 Portfolio polish

Labels: Nice to have, Task

**Tasks**

- [ ] Screenshots and a short GIF in README
- [ ] Architecture section with diagram
- [ ] Write-up on highlight anchoring for sofiaa.cl

## In progress

_(empty)_

## Done

### Design spec

Labels: Task

### Scaffold Electron + Svelte + TypeScript project

Labels: Task
