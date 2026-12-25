# Backup format

A `.whylight` file is a zip. Rename it to `.zip` and any tool can open it.

```
manifest.json
data/papers.jsonl
data/highlights.jsonl
data/…            one file per table
```

`manifest.json` holds the format number, app and schema versions, creation date, rows per table, the
SHA-256 of every data file, and the list of PDFs the library knows (hash, name, and whether a copy was
made).

Each `.jsonl` file has one row per line, with the column names from [DATABASE.md](DATABASE.md). Deleted rows
are included, because the trash is part of your work, and so is the undo history. The search index, page
text and job queue are left out: Whylight rebuilds them. API keys and folder paths are left out too, so a
backup is safe to move to another computer.

PDF copies are next to the backup, not inside it:

```
Whylight 2026-12-24 20.15.00.whylight
PDFs/<sha256>.pdf
```

Keep the `PDFs` folder with the backups when you move them. Without it, everything you wrote still restores,
and papers show **PDF needed** until you drop in any copy.

Restoring checks every hash first, refuses files from a newer Whylight, and upgrades older ones through
the same migrations as the live database.

Merging reads the same file. It adds what is new, uses the undo history in the backup to see which side
changed what, and asks when both did ([decision 0010](decisions/0010-merging-libraries.md)).
