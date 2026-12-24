# Whylight: development plan

Nov 4, 2026 · @sofi

## Overview

Whylight is a local-first Windows desktop app for reading research papers. Every highlight carries a reason, every change can be undone, and backups are small files without the PDFs. It is a personal tool first and an open-source portfolio project second. The product is described in the [design spec](https://claude.ai/artifact/9KG4gU1fCUGipqNvwztG1Z). This doc is the plan for building it.

**Links**

- Repo: [github.com/levitaet/whylight](https://github.com/levitaet/whylight) (MIT)
- Design spec: [Whylight design spec](https://claude.ai/artifact/9KG4gU1fCUGipqNvwztG1Z) (still titled Marginalia)
- Board: Trello board "Whylight", created from `board.json` with `push_trello.py`

**Goals**

1. Read and highlight papers with reasons in Whylight instead of any other tool.
2. Find any highlight or idea in under 30 seconds.
3. Never lose work: global undo, per-item history, tested backup and restore.
4. Fill metadata from free open sources without an LLM.
5. Keep a clean, tested, documented codebase worth showing.

**Non-goals**

- No cloud sync server, accounts or web version.
- No iPad app; handwriting arrives as Goodnotes PDFs.
- No LLM features in the core.
- No automatic PDF downloading; you bring your own PDFs.
- macOS and Linux builds are not a priority.

**Effort**

About 250–420 hours in total, which is 7–12 months at 8 hours a week. Phase 1 should be usable in 1–2 months.

## Stack and architecture

Electron with TypeScript and Svelte 5, bundled by electron-vite, storing everything in one SQLite file. The full component diagram is in the spec.

| Layer | Choice | Why |
| --- | --- | --- |
| Shell | Electron + electron-vite | Chromium renders pdf.js reliably on Windows |
| UI | Svelte 5 + TypeScript | Small, fast, little boilerplate |
| Database | SQLite via better-sqlite3, FTS5 for search | One local file, fast full-text search, synchronous API in the main process |
| PDF | pdf.js (pdfjs-dist) | Text layer for selection and anchoring |
| Background work | Worker threads or an Electron utility process | Lookups, indexing and backups never freeze the UI |
| Tests | Vitest, Playwright for Electron | Unit tests for main code, one end-to-end smoke test |
| Packaging | electron-builder (NSIS installer) | Windows installer from CI |
| Metadata sources | Crossref, arXiv, DBLP, OpenAlex, Semantic Scholar; GROBID optional | Free and open, no LLM |

**Process layout**

- **Main process** owns the database, the command layer, importers, exporters, metadata adapters and the job queue.
- **Preload** exposes one typed API (`window.whylight`) over IPC. The renderer never touches Node or SQLite directly.
- **Renderer** is the Svelte UI and the pdf.js viewer.

**Architecture rules (day one)**

1. All writes go through the command layer. Each command has `apply()` and `revert()` and writes an `op_log` row in the same transaction, so undo and history come for free.
2. Metadata sources sit behind one adapter interface: `lookup(id)` and `search(title)`.
3. The database, importers and exporters contain no UI code, so they can be tested alone.
4. Long tasks run as jobs in a background queue with a visible status panel.
5. The backup round trip (export, wipe, restore, compare) has an automated test from the start.
6. Ids are UUIDs, every table has `created_at`, `updated_at` and `deleted_at` (soft delete).
7. The live database lives in AppData and never in a synced folder. Backups can go anywhere.
8. Highlights store three selectors: geometry, text position and text quote with prefix and suffix. Orphans are never deleted automatically.
9. Build for plug-ins from the start, even before a plug-in API exists. Metadata sources, highlight kinds, exporters and report templates are registries that core code fills, so a plug-in can later add to them through the same interfaces. A plug-in may only write through commands, so its changes undo like any other.

## Repo, workflow and conventions

Work in small branches merged into `main` through pull requests, even solo, so the history and CI runs read well on GitHub.

**Folder layout (target)**

```
src/
  main/
    db/          schema, migrations, queries
    commands/    one file per command (apply + revert)
    metadata/    adapters: crossref, arxiv, dblp, openalex, s2, grobid
    backup/      exporter, importer, matcher
    jobs/        queue and workers
    ipc/         handlers that call commands and queries
    index.ts
  preload/       typed window.whylight API
  renderer/src/
    routes/      Library, Reader, Search, Projects, Settings
    components/
    reader/      pdf.js viewer, highlight layer
    stores/
  shared/        types and constants used by main and renderer
tests/
  unit/  e2e/  fixtures/   (fixtures = small open-access PDFs)
docs/
  SPEC.md  ARCHITECTURE.md  NOTES.md  decisions/
```

**Daily workflow**

1. Pick the top card in the current phase list on Trello and move it to In progress.
2. Create a branch: `feat/us-04-highlights`, `fix/...`, `chore/...`, `docs/...`.
3. Write the test first for anything in `main/` or `shared/`.
4. Commit in small steps with conventional messages: `feat(reader): add text layer`, `fix(backup): keep note PDFs`.
5. Push, open a pull request, let CI pass, then squash-merge.
6. Tick the card's acceptance criteria and move it to Done.

**Conventions**

- TypeScript `strict` everywhere. No `any` without a comment saying why.
- ESLint and Prettier run in CI. Format on save in the editor.
- One command per user action. A bulk action is one command, so it undoes in one step.
- Database changes only through numbered migrations, never by editing an old one.
- Record bigger choices as short decision notes in `docs/decisions/` (context, decision, consequences).
- Tag releases `v0.1.0`, `v0.2.0` and so on. One release per finished phase.
- Never commit PDFs, databases, `.whylight` backups, `.env` or tokens. `.gitignore` already covers them.

## Roadmap and user stories

Six phases, each closed by a gate tested against your own reading. Don't start a phase until the previous gate passes; real use will reorder the backlog, and that's the point. Acceptance criteria and task checklists for every card are on the Trello board.

&#91;embedded content: roadmap · 6 phases, 4 gates, not to scale\]

Phase 1 is the first version you can use every day. Each later phase starts only after the gate before it passes.

### Phase 0: Planning and setup

| ID | Item | Priority |
| --- | --- | --- |
| SPIKE-01 | Try Zotero for an hour and list what it fails to do for you | Must |
| SPIKE-02 | pdf.js prototype: select text, log page, offsets and rectangles | Must |
| SPIKE-03 | better-sqlite3 in Electron on Windows, with FTS5 | Must |
| TASK-01 | Repo housekeeping: README, LICENSE, docs/SPEC.md, issue templates | Must |
| TASK-02 | CI on GitHub Actions (windows-latest): lint, typecheck, test, build | Must |
| TASK-03 | Folder structure, typed IPC, ARCHITECTURE.md | Must |
| TASK-04 | Database schema v1 and migration runner | Must |
| TASK-05 | Test setup: Vitest, in-memory SQLite, PDF fixtures, Playwright smoke test | Must |
| TASK-06 | App shell: layout, routes, themes, shortcut registry | Must |

### Phase 1: Core loop

| ID | As a reader, I want… | Priority |
| --- | --- | --- |
| US-01 | to drag PDFs in so that my papers are in one library | Must |
| US-02 | a library list so that I can open a paper quickly | Must |
| US-03 | a comfortable PDF reader so that I can read inside the app | Must |
| US-04 | to highlight text and write why it matters so that I remember my thinking | Must |
| US-05 | to edit and delete highlights, with a trash, so that notes stay accurate | Must |
| US-06 | Ctrl+Z to undo any change so that I'm never afraid to edit | Must |
| US-07 | past versions of a highlight or note so that I can bring one back | Nice to have |
| US-08 | a `.whylight` backup without PDFs so that backups are small and safe | Must |
| US-09 | to restore a backup so that I never lose my work | Must |
| US-10 | my highlights to attach to a re-downloaded copy of the same paper | Must |
| US-11 | unplaceable highlights kept as orphans so that nothing is silently lost | Must |

**Gate 1:** read 5 real papers in Whylight for a week, restore one backup on a clean profile, then reorder the backlog. Release `v0.1.0`.

### Phase 2: Metadata

| ID | As a reader, I want… | Priority |
| --- | --- | --- |
| US-12 | DOI and arXiv ids found automatically so that I don't type metadata | Must |
| US-13 | metadata from free sources, with provenance, so that my library is tidy | Must |
| US-14 | a title search when there's no id | Must |
| US-15 | a "metadata not found: add manually or keep empty" choice | Must |
| US-16 | my manual edits locked so that lookups never overwrite them | Must |
| US-17 | authors kept in exact order, with the field's convention noted | Must |
| US-18 | a page per author listing everything I've read by them | Must |
| US-19 | a page per venue | Nice to have |
| US-20 | an optional context card: how I found it and why I'm reading it | Nice to have |
| US-21 | slow work in a background queue so that the app never freezes | Must |

**Gate 2:** import 20 papers you actually read, count manual fixes per source, fix the worst one.

### Phase 3: Organize and search

| ID | As a reader, I want… | Priority |
| --- | --- | --- |
| US-22 | full-text search over papers, highlights, reasons and notes | Must |
| US-23 | to rummage with filters, saved searches and a random highlight | Must |
| US-24 | projects so that each piece of research has its own space | Must |
| US-25 | collections, tags and custom fields, with bulk edits | Must |
| US-26 | nine highlight kinds with icons and faint, editable hints | Must |
| US-27 | to mark questions answered and link the answer | Must |
| US-28 | each reading as its own layer so that new highlights stay separate | Must |
| US-29 | my reading sittings logged | Nice to have |

**Gate 3:** find 10 things you remember reading, each in under 30 seconds.

### Phase 4: Research tools

| ID | As a researcher, I want… | Priority |
| --- | --- | --- |
| US-30 | typed links between papers and highlights so that I can map ideas | Must |
| US-31 | a comparison matrix of papers × my fields, exportable to CSV | Must |
| US-32 | a paper report from my highlights, with the highlighted PDF appended | Must |
| US-33 | BibTeX for a paper or project | Nice to have |
| US-34 | to import Goodnotes PDFs of handwritten notes, searchable when they have text | Must |
| US-35 | to clip handwritten notes onto highlights or an extra notes section | Must |
| US-36 | a gentle hint that handwriting transcripts can be imperfect | Must |

**Gate 4:** write one real literature review or related-work section with Whylight.

### Phase 5: Extras and release

| ID | Item | Priority |
| --- | --- | --- |
| US-37 | Merge restore across two computers, with conflicts to settle | Nice to have |
| US-38 | Automatic backups into a Google Drive folder, with rotation | Nice to have |
| US-39 | Optional GROBID for hard PDFs, off by default | Nice to have |
| US-40 | Plug-ins: a documented API for metadata sources, highlight kinds, exporters and templates, loaded from a plug-ins folder with permissions | Nice to have |
| US-41 | Import from Zotero: library, collections and annotations, so switching costs nothing | Nice to have |
| TASK-07 | Windows installer, icon, release workflow, CHANGELOG | Must |
| TASK-08 | First-run setup, settings page, shortcuts page | Nice to have |
| TASK-09 | Portfolio polish: screenshots, GIF, architecture write-up | Nice to have |

## Testing and definition of done

Test the main process heavily and the UI lightly. Data loss is the bug that matters most, so undo, backup and re-anchoring get the strictest tests.

| Area | Test type | What it proves |
| --- | --- | --- |
| Commands | Unit (Vitest, in-memory SQLite) | Every command applied then reverted leaves the database identical |
| Backup | Round trip | Export, wipe, restore, compare row by row |
| Anchoring | Unit with fixtures | Highlights re-attach on a second version of the same arXiv paper |
| Metadata adapters | Unit with recorded responses | Parsing works offline; no live API calls in CI |
| Id sniffing and title match | Unit with table-driven cases | DOI and arXiv regexes, candidate scoring |
| Search | Benchmark | Under 300 ms on 500 papers |
| App | Playwright for Electron | App starts, imports a PDF, creates a highlight, undoes it |

**A card is done when**

- [ ] Every acceptance criterion on the Trello card is ticked
- [ ] New main-process code has tests, and CI is green on Windows
- [ ] Every write goes through a command and undoes correctly
- [ ] Typecheck and lint pass with no new warnings
- [ ] Any schema change has a migration, and the backup format still round-trips
- [ ] The pull request is merged into `main`

**A phase is done when** its gate passes and a tagged release is on GitHub.

## Risks, open questions and decisions

**Risks**

| Risk | Effect | Fallback |
| --- | --- | --- |
| pdf.js selection is unreliable on two-column or scanned papers | Highlights land in the wrong place | SPIKE-02 first; fall back to geometry-only highlights on bad pages |
| better-sqlite3 native build breaks on Electron updates | App won't start after an upgrade | Pin the Electron version; rebuild in CI; the sql.js WASM build as a last resort |
| Re-anchoring fails between PDF versions | Orphaned highlights | Text-quote fuzzy match, orphans panel, manual re-attach |
| Metadata APIs change limits or go down | Lookups fail | Adapter interface, offline queue, manual entry always works |
| Scope creep on a long solo project | Never reaching daily use | Gates; Nice-to-have cards wait until Phase 5 |
| Losing motivation mid-way | Unfinished repo | Ship `v0.1.0` early and use it daily |

**Open questions**

- [ ] Which nine highlight kinds, exactly, and their icons? Settle after Gate 1.
- [ ] Default backup schedule: on quit, daily, or both?
- [ ] Should the library folder default to Documents\\Whylight or AppData?
- [ ] Clean up and rename the design spec (Marginalia → Whylight) before adding it as docs/SPEC.md.

**Decisions log**

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-11-04 | Design for plug-ins now, ship the plug-in API in Phase 5 | Registries cost little early and are hard to retrofit |
| 2026-11-04 | Position against Zotero: reasons, read-throughs, undo, typed links, matrix; add a Zotero import | Zotero already covers library, metadata and citations |
| 2026-11-04 | Board on Trello, generated from `board.json` | Microsoft Planner needs a work or school account |
| 2026-11-04 | Name: Whylight; repo levitaet/whylight, MIT | Name free on npm and GitHub; open source for the portfolio |
| 2026-11-04 | Scaffold from the official electron-vite `svelte-ts` template | Standard setup; typecheck fixed with strict mode and skipLibCheck |
| 2026-11-03 | Windows is the main target | You use Windows nearly all the time |
| 2026-11-03 | iPad only for handwritten notes, imported as Goodnotes PDFs | Highlighting is easier on the PC; no iPad app or server |
| 2026-11-03 | Keep all nine highlight kinds, prompts as faint hints | One free-text field, less friction |
| 2026-11-03 | Bring your own PDFs; backups exclude PDFs by default | Small backups; you always have the PDFs first |
| 2026-11-03 | Merge restore deferred to Phase 5 | Multi-computer use is low priority |
