# Notes

## SPIKE-01: Zotero (2026-11-27)

**Verdict:** Zotero is too clunky to read papers in. I didn't finish the full three-paper trial. Some
of this may be me not knowing Zotero well, but the overall feel matters on its own: I'm not a fan.

**Where Zotero fails me**

- There's no mode where it becomes _just a reader_. The library, item panes and tabs stay around the
  PDF, so reading feels like working inside a reference manager.
- It's clunky to use on a normal day, even when the features I want exist somewhere.

**What this means for Whylight**

- Reading comes first. The reader view must be distraction-free, and opening a paper should feel like
  opening a book, not a database record (US-03, TASK-06).
- Library and metadata are there to support reading. They must never crowd the page.
- The Zotero positioning in the decision log stays as it is: reasons, read-throughs, undo, typed
  links, the matrix, and a Zotero import (US-41) so switching costs nothing.

## SPIKE-02: pdf.js text layer and selection (2026-11-27)

Prototype: `src/renderer/src/spike/` (throwaway; the real reader will be rebuilt under
`src/renderer/src/reader/`). pdf.js 6.5 renders the canvas and text layer; a selection is turned into
the three selectors from the architecture rules.

**How the selectors are computed**

- _Text position:_ the page text is the text items joined in order, with `\n` after items that end a
  line. pdf.js creates exactly one span per text item, so a DOM boundary (text node + offset) maps to
  `itemStart[i] + offset`. Selections across pages become one selector per page.
- _Text quote:_ `exact` plus 32 characters of `prefix` and `suffix` from the page text.
- _Geometry:_ rects in PDF user space (points, origin bottom-left), so they survive zoom changes.

**Results on the synthetic two-column fixture** (`tests/fixtures/two-column-sample.pdf`)

| Case                                        | Offsets match the browser selection  | Rects           |
| ------------------------------------------- | ------------------------------------ | --------------- |
| Within one line                             | yes                                  | 1               |
| Across 4 lines in a column                  | yes                                  | 4, one per line |
| Across columns (end of left → top of right) | yes                                  | 4               |
| Across pages                                | yes                                  | 1 + 1           |
| Re-render at 200% from stored PDF rects     | all 11 boxes land on the right lines |                 |

**Pitfalls found and fixed**

- `Range.getClientRects()` also returns the boxes of whole elements inside the range: other
  highlights, and even the next page's canvas. Measure only the selected slice of each text node.
- Each line comes back as two nearly identical rects; merge rects on the same line.
- pdf.js 6 API changes: `PDFDocumentProxy.destroy()` is gone (destroy the loading task),
  `convertToViewportRectangle` is gone (convert two points), `isEvalSupported` is gone.
- Scanned papers need the wasm decoders: CSP must allow `'wasm-unsafe-eval'`, and the `cmaps`,
  `standard_fonts`, `wasm` and `iccs` folders are copied to `out/renderer/pdfjs/` at build time.

**Still to check with real papers:** a real two-column arXiv paper (ligatures, hyphenation, math), a
scanned paper (expect no text layer → geometry-only highlights), and the packaged app (file:// URLs).

## SPIKE-03: better-sqlite3 in Electron on Windows (2026-11-27)

**Verdict:** works, and it's easier than the plan feared.

- better-sqlite3 13 ships one prebuilt Node-API binary per platform (`prebuilds/win32-x64.node`),
  so the same binary loads in Node 24 and Electron 44. No `electron-rebuild`, no Visual Studio
  toolchain. This removes most of the "native build breaks on Electron updates" risk.
- SQLite 3.54.1 with FTS5. `tokenize = 'unicode61 remove_diacritics 2'` folds accents: `arbol`
  matches "Árbol". `bm25()` ranking works.
- The main process opens `%APPDATA%\whylight\spike-03.db` (WAL mode) and runs an FTS5 `MATCH`.
- `npm run build:unpack` puts the `.node` files in `app.asar.unpacked`, and the packaged exe passes
  the same check (`WHYLIGHT_SPIKE_EXIT=1 dist\win-unpacked\whylight.exe` writes
  `spike-03-result.json` and exits).
- Renderer-only libraries (pdfjs-dist) belong in `devDependencies`: Vite bundles them, and as a
  runtime dependency pdf.js pulled in `@napi-rs/canvas` (a Skia binary) for nothing.

**For TASK-04:** `app.getPath('userData')` is _Roaming_ AppData. Rule 7 says the live DB must
never sit in a synced folder, and Roaming can sync on managed machines. Prefer
`app.getPath('sessionData')` or `%LOCALAPPDATA%\Whylight` for the live DB, and record the choice in
`docs/decisions/`.

**Checkpoint 1 (user test on real papers):** two-column selection and highlights are good, and
highlights stay put when zooming. The packaged exe behaves the same as dev. Open issue for US-03:
the fixed zoom is too large in a small window (you only see the top-left of the page). The reader
should default to fit-to-width.
