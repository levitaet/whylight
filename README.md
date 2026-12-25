# Whylight

[![CI](https://github.com/levitaet/whylight/actions/workflows/ci.yml/badge.svg)](https://github.com/levitaet/whylight/actions/workflows/ci.yml)

A local-first PDF reader and research library for Windows, where every highlight keeps its reason.

- **Reasons first.** Select a passage, say what kind it is, and write why it mattered.
- **Metadata fills itself in.** Titles, authors and venues come from Crossref, arXiv, DBLP, OpenAlex and Semantic Scholar. What you type is never overwritten.
- **Find it again.** Search everything you read and wrote, typos included, and filter by kind, project, tag or year.
- **Write from it.** Link papers and highlights, compare papers side by side, and export reports and BibTeX.
- **Handwriting included.** Attach the PDF of your tablet notes and pin pieces of it to highlights.
- **Nothing is lost.** Every change can be undone, even after a restart.
- **Yours.** One local database, no account, no cloud. Backups are small, documented files.

**Status:** in development. There is no release yet.

## Run it

You need Node 24 or newer.

```bash
npm install
npm run dev
```

| Command             | What it does                                     |
| ------------------- | ------------------------------------------------ |
| `npm test`          | Unit tests                                       |
| `npm run test:e2e`  | Drives the built app (run `npm run build` first) |
| `npm run typecheck` | TypeScript and Svelte checks                     |
| `npm run lint`      | ESLint                                           |
| `npm run build:win` | Windows installer in `dist/`                     |

## Documentation

- [Architecture](docs/ARCHITECTURE.md), [database model](docs/DATABASE.md) and [app flow](docs/APP-FLOW.md)
- [Decisions](docs/decisions/README.md) and [backup format](docs/BACKUP-FORMAT.md)
- [Development plan](docs/development-plan.md) and [backlog](docs/BACKLOG.md)
- [Contributing](CONTRIBUTING.md)

## License

[MIT](LICENSE)
