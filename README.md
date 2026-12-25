# Whylight

[![CI](https://github.com/levitaet/whylight/actions/workflows/ci.yml/badge.svg)](https://github.com/levitaet/whylight/actions/workflows/ci.yml)

A local-first PDF reader and research library for Windows, where every highlight keeps its reason.

![The reader: three highlights in a paper, each with its kind and reason beside it](docs/images/reader.png)

- **Reasons first.** Select a passage, say what kind it is, and write why it mattered.
- **Metadata fills itself in.** Titles, authors and venues come from Crossref, arXiv, DBLP, OpenAlex and Semantic Scholar. What you type is never overwritten.
- **Find it again.** Search everything you read and wrote, typos included, and filter by kind, project, tag or year.
- **Write from it.** Link papers and highlights, compare papers side by side, and export reports and BibTeX.
- **Handwriting included.** Attach the PDF of your tablet notes and pin pieces of it to highlights.
- **Nothing is lost.** Every change can be undone, even after a restart.
- **Yours.** One local database, no account, no cloud. Backups are small, documented files, and two computers can merge theirs.
- **Moving in is easy.** Import papers, notes and highlights [from Zotero](docs/ZOTERO.md).

![Selecting a sentence, pressing 1 for "Key claim" and typing why it matters](docs/images/highlight.gif)

| A project gathers its open questions and links                                         | Search forgives typos                                                     |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![A project with an open question, two papers and their link](docs/images/project.png) | ![A misspelled search that still finds the paper](docs/images/search.png) |

**Status:** in development. There is no release yet.

## Run it

You need Node 24 or newer.

```bash
npm install
npm run dev
```

| Command               | What it does                                     |
| --------------------- | ------------------------------------------------ |
| `npm test`            | Unit tests                                       |
| `npm run test:e2e`    | Drives the built app (run `npm run build` first) |
| `npm run typecheck`   | TypeScript and Svelte checks                     |
| `npm run lint`        | ESLint                                           |
| `npm run build:win`   | Windows installer in `dist/`                     |
| `npm run screenshots` | Pictures for this page, after a build            |

## How it works

```mermaid
flowchart LR
  subgraph renderer [Window]
    UI[Svelte views] --- PDF[pdf.js reader]
  end
  subgraph main [Main process]
    Commands[Command bus] --> DB[(SQLite)]
    Services[Search, import, export, backup] --> DB
    Services --> Commands
    Jobs[Job queue] --> Services
  end
  UI -- "run(command)" --> Commands
  UI -- reads --> Services
  Services -- ids and titles only --> Sources[Metadata sources]
  Services --> Worker[PDF text worker]
  Services --> Sandbox[Plug-in sandbox]
```

- **Every change is a command.** It is saved together with the rows it changed, which gives undo, history and the merging of two libraries.
- **A highlight remembers its place in three ways,** so it survives a new version of the PDF. [How that works](docs/highlight-anchoring.md).
- **Plug-ins run in an engine of their own.** None of them ever has both your notes and a network. [Write one](docs/PLUGINS.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md), [database model](docs/DATABASE.md) and [app flow](docs/APP-FLOW.md)
- [Decisions](docs/decisions/README.md) and [backup format](docs/BACKUP-FORMAT.md)
- [Zotero import](docs/ZOTERO.md), [plug-ins](docs/PLUGINS.md) and [GROBID](docs/GROBID.md)
- [Changelog](CHANGELOG.md)
- [Development plan](docs/development-plan.md) and [backlog](docs/BACKLOG.md)
- [Contributing](CONTRIBUTING.md)

## License

[MIT](LICENSE)
