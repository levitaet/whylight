# 0007: One lookup asks every source, and a wrong match is worse than none

**Context.** No free source is complete. Crossref lacks most preprints and abstracts, OpenAlex rebuilds
abstracts and sometimes gets names wrong, and DBLP and Semantic Scholar often refuse requests. Ids read from a PDF
can belong to a paper it cites.

**Decision.** Ask all sources at once and merge per field, with a fixed order of trust and exceptions where
another source knows better (`src/main/metadata/merge.ts`). Every field remembers its source. Metadata is
filled in without asking only when the title is printed on the first page, or when a title search finds the
same title and one of its authors is on the first page. Otherwise the user chooses.

A paper known only as a preprint is also searched by title, because most sources don't link it to its
published version.

**Consequences.** One failing source never blocks a lookup. When more than half fail, the job waits and tries
again. A lookup takes some seconds, which is fine in the background. Raw answers are kept, so the editor can
show what other sources say without asking again.
