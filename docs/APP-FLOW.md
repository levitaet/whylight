# App flow

## Screens

```mermaid
flowchart LR
  Library -->|open| Reader
  Library --> Paper[Paper page]
  Paper --> Reader
  Search -->|exact spot| Reader
  Projects --> Matrix[Comparison]
  Paper --> Report[Report and citation]
  Paper --> Notes[Handwritten notes]
  Search --> Notes
  Projects --> Reader
  Paper --> Author[Author / venue page]
  Author --> Paper
  Reader -->|focus mode| Focus[Only the page]
  Settings --> Backup[Backup and restore]
```

The library is where the app opens. Reading comes first (see SPIKE-01 in [NOTES](NOTES.md)): the reader
hides the app's navigation, and focus mode hides everything except the page. Back and Forward
return to the exact place.

## Adding a paper

```mermaid
flowchart TD
  Drop[Drop PDFs] --> Hash[SHA-256]
  Hash -->|already here| Known[Say so, open the existing paper]
  Hash -->|new| Analyze[Worker reads text, title and ids]
  Analyze --> Match{Same work as<br/>a paper in the library?}
  Match -->|no| Copy[Copy the PDF to the library folder]
  Match -->|its PDF is missing| Relink
  Match -->|maybe| Ask[Ask: new version or separate paper]
  Ask -->|new version| Relink[Re-anchor highlights by quote]
  Ask -->|separate| Copy
  Copy --> Command[One import command for the whole batch]
  Command --> Readable[Readable now]
  Command --> Lookup[Metadata job in the background]
```

Metadata never blocks reading. A lookup that fails offline waits and retries by itself.

## Finding metadata

```mermaid
flowchart TD
  Job[Lookup job] --> Ids{DOI or arXiv id?}
  Ids -->|yes| Ask[Ask all sources by id]
  Ask --> Check{Title printed<br/>on page 1?}
  Check -->|yes| Published[Preprint: also look for<br/>the published version]
  Published --> Merge[Merge per field, skip locked ones]
  Check -->|no| Search
  Ids -->|no| Search[Search by the title on page 1]
  Search --> Safe{Same title, and an<br/>author on page 1?}
  Safe -->|yes| Merge
  Safe -->|similar titles| Choose[The user chooses]
  Safe -->|nothing| NotFound[Not found: add manually,<br/>search again or keep empty]
  Choose --> Merge
```

The reasons are in [decision 0007](decisions/0007-metadata-merging.md).

## Making a highlight

1. Select text. The selection becomes one anchor per page plus a quote with context.
2. Press `1` to `9` for a kind, or click one. The highlight is saved at this point.
3. The reason field is already focused. Type, press Enter. Esc leaves the reason empty.

Step 2 is one command and step 3 another, so Ctrl+Z first clears the reason, then removes the highlight.

## Finding it again

```mermaid
flowchart LR
  Words[Words] --> Known{In the library?}
  Known -->|no| Similar[Use similar words, and say so]
  Known -->|yes| Match[Titles, authors, highlights,<br/>reasons, notes, pages]
  Similar --> Match
  Match --> Filter[Filters: kind, project, tag, ...]
  Filter --> Results[Papers with their hits]
  Results --> Highlight[Highlight: opens it]
  Results --> Page[Page text: opens and marks it]
```

## Handwritten notes

```mermaid
flowchart LR
  Tablet[PDF from the tablet] --> Attach[Attach to a paper]
  Attach --> Text{Handwriting<br/>recognized?}
  Text -->|yes| Index[Search finds it]
  Text -->|no| Say[Say that search can't read it]
  Attach --> Box[Draw a box around a piece]
  Box --> Highlight[On a highlight]
  Box --> Extra[In the extra notes]
```

When a search finds little, it suggests looking through the notes by eye.

## Every change

```mermaid
sequenceDiagram
  participant UI as Renderer
  participant IPC as window.whylight
  participant Bus as CommandBus
  participant DB as SQLite
  UI->>IPC: run('highlight.update', input)
  IPC->>Bus: execute(command, input)
  Bus->>DB: BEGIN
  Bus->>DB: apply(): row changes, recorded as diffs
  Bus->>DB: insert op_log
  Bus->>DB: COMMIT
  Bus-->>UI: changed(tables), next undo label
  UI->>IPC: re-query what is on screen
```

Undo replays the recorded diffs backwards. Redo replays them forwards. Both survive a restart because
the log is in the database.

## Restoring

Preview (counts, version, missing PDFs) → automatic safety backup → replace or merge → PDFs reconnect by
hash from the backup's `PDFs/` folder → anything left shows as **PDF needed**. Dropping any copy of that
paper attaches it and re-anchors its highlights. Highlights that can't be placed become orphans. They are
never deleted.

## Two computers

```mermaid
flowchart TD
  Pick[Pick a backup from the other computer] --> Preview[Now and in the backup, side by side]
  Preview -->|replace| Safety[Back up this library first] --> Replaced[The library is the backup]
  Preview -->|merge| Rehearse[Run the merge and roll it back]
  Rehearse --> Shown[What is new, and what both changed]
  Shown --> Settle[Keep mine or theirs, newest suggested]
  Settle --> Merged[One step, which Undo takes back]
```

Merge on the first computer, then merge its next backup on the second one. Both then hold the same library,
and nothing is asked twice.
