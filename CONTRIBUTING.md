# Contributing

1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The rules there are firm, above all: user data
   changes only through commands.
2. Branch from `main`: `feat/…`, `fix/…`, `chore/…` or `docs/…`.
3. Write the test first for anything in `src/main` or `src/shared`.
4. Before you push: `npm run lint && npm run typecheck && npm test`.
5. Use conventional commits, such as `feat(reader): add text layer`.

Never commit PDFs, databases, backups or tokens. Test PDFs in `tests/fixtures` must be synthetic or
openly licensed.

## Releasing

1. In `CHANGELOG.md`, replace "not released yet" with the date, and set the same version in `package.json`.
2. Push a tag such as `v0.1.0`. GitHub builds the installer, tests the packaged app and drafts a release.
3. Install the draft's `setup.exe` once by hand, then publish the draft.
