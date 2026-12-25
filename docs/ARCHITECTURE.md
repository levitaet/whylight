# Architecture

Whylight is an Electron app with three parts that only meet at typed boundaries.

```mermaid
flowchart LR
  subgraph Renderer
    Views[Svelte views] --> Stores
    Reader[pdf.js reader] --> Stores
  end
  subgraph Preload
    API[window.whylight]
  end
  subgraph Main
    IPC[ipc] --> Bus[commands]
    IPC --> Queries[db/queries]
    IPC --> Services[library, metadata, backup, reports]
    Services --> Bus
    Services --> Jobs[jobs]
    Bus --> DB[(SQLite)]
    Queries --> DB
    Services --> Worker[PDF worker thread]
  end
  Stores --> API --> IPC
```

| Folder              | Responsibility                                                 |
| ------------------- | -------------------------------------------------------------- |
| `src/shared`        | Entity types, the API contract, and pure logic both sides need |
| `src/main/db`       | Connection, migrations, row encoding, read queries             |
| `src/main/search`   | Full-text search, filters and excerpts                         |
| `src/main/commands` | Every user-data write, the undo log                            |
| `src/main/library`  | Import, file storage, relinking                                |
| `src/main/pdf`      | Text extraction in a worker thread                             |
| `src/main/metadata` | Source adapters and merge rules                                |
| `src/main/backup`   | Export, restore, merge                                         |
| `src/main/export`   | Reports, BibTeX and CSV                                        |
| `src/main/jobs`     | Persistent background queue                                    |
| `src/main/zotero`   | Import from Zotero                                             |
| `src/main/plugins`  | Plug-ins and the sandbox they run in                           |
| `src/main/ipc`      | Maps the API contract to the code above                        |
| `src/preload`       | Exposes `window.whylight`, nothing else                        |
| `src/renderer`      | Svelte UI and the pdf.js reader                                |

`src/main/index.ts` is the composition root: the only place that creates services and passes them their
dependencies. Everything else receives what it needs, so tests can use an in-memory database and fakes.

## Rules

1. User data changes only through commands ([0001](decisions/0001-undo-by-row-diffs.md),
   [0002](decisions/0002-user-data-and-app-state.md)). One user action is one command.
2. Metadata sources implement one interface: `lookup(id)` and `search(title)`.
3. The database, importers and exporters contain no UI code.
4. Slow work runs in the job queue, with visible status.
5. The backup round trip (export, wipe, restore, compare) has an automated test.
6. The renderer never touches Node or SQLite.
7. The schema changes only through new numbered migrations.
8. Extension points are registries: metadata sources, highlight kinds, exporters, report templates.
   [Plug-ins](PLUGINS.md) add to them.

See also: [database model](DATABASE.md), [app flow](APP-FLOW.md), [decisions](decisions/README.md).
