# 0009: Links, comparisons, reports and handwriting

**Context.** Phase 4 turns highlights into something to write from: typed links, a comparison table, reports,
citations and handwritten notes.

**Decision.**

- A link is stored once, with a name for each direction. Each end shows it in its own words. The project graph is
  drawn from the same rows and placed by a small layout function without randomness, so it looks the same every time.
- A comparison stores where its papers come from and which columns it has, never values. Cells of the user's own
  fields are the same values the paper page shows, so there is one place to edit them.
- A report is Markdown filled in from a template. The PDF is that Markdown printed by a hidden window that runs no
  scripts and loads nothing. Text from papers is escaped first.
- The highlighted paper is added with pdf-lib. The PDF in the library is never changed.
- A citation key is created once and then only changes by hand. Papers in the trash keep theirs, because they can
  come back.
- A handwritten clip stores a page and a box, not an image. It is drawn from the notes PDF when needed, which keeps
  backups small. A clip whose highlights were all deleted shows under the paper's extra notes, so it stays visible.

**Consequences.** Clips need their notes PDF, so those PDFs are part of every backup. Whylight does not recognize
handwriting: it uses the text the tablet app put in the PDF. Search says when a look through the notes may help.
Password-protected papers can't be added to a report.
