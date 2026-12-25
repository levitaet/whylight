# Decisions

Short records of choices that shape the code: context, decision, consequences.

| #                                       | Decision                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| [0001](0001-undo-by-row-diffs.md)       | Commands record row diffs, and undo replays them                              |
| [0002](0002-user-data-and-app-state.md) | Only user data goes through commands                                          |
| [0003](0003-live-database-location.md)  | The live database is in Local AppData, PDFs in Documents                      |
| [0004](0004-one-command-channel.md)     | One typed channel for all commands                                            |
| [0005](0005-pdfjs-viewer.md)            | The reader builds on pdf.js's own viewer                                      |
| [0006](0006-backup-format.md)           | Backups are a zip of JSON lines, with PDFs beside them                        |
| [0007](0007-metadata-merging.md)        | One lookup asks every source, and a wrong match is worse than none            |
| [0008](0008-search-and-filters.md)      | Search in SQLite, filters in code                                             |
| [0009](0009-research-tools.md)          | Links, comparisons, reports and handwriting                                   |
| [0010](0010-merging-libraries.md)       | The undo log tells which side of a merge is newer                             |
| [0011](0011-plug-ins-in-a-sandbox.md)   | Plug-ins run in an engine of their own, and never have both notes and network |
