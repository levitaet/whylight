# 0006: Backups are a zip of JSON lines, with PDFs beside them

**Context.** Backups must be small, readable without Whylight, and still able to keep hard-to-find PDFs.

**Decision.** A `.whylight` file is a zip with `manifest.json` and one `data/<table>.jsonl` per table. PDF
copies go into a `PDFs/` folder next to the backup, named by SHA-256, so each is written once however many
backups you keep. Modes: *Marked only* (default), *All*, *None*. Handwritten notes are copied in every mode.

**Consequences.** Moving a backup to another computer means moving the folder, not only the file. A backup
without the folder still restores all notes, and the papers show as *PDF needed*.
