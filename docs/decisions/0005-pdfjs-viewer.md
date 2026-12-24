# 0005: The reader builds on pdf.js's own viewer

**Context.** SPIKE-02 rendered pages by hand. A real reader also needs lazy rendering, sharp zoom, find,
internal links and reliable selection. pdf.js ships all of that in `pdfjs-dist/web/pdf_viewer.mjs`.

**Decision.** Use `PDFViewer`, `PDFFindController` and `PDFLinkService`. Whylight adds its own highlight
overlay and selection mapping on top.

**Consequences.** Much less code to maintain. Text offsets must be computed exactly the way the viewer does
(`disableNormalization`, marked content), so main and renderer share one `page-text` module and one pdf.js
version.
