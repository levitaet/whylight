# 0003: The live database is in Local AppData, PDFs in Documents

**Context.** SQLite files corrupt in synced folders. `app.getPath('userData')` is _Roaming_ AppData, which
managed machines can sync. PDFs, on the other hand, should be visible and easy to back up.

**Decision.** `library.db` lives in `%LOCALAPPDATA%\Whylight`. PDFs live in `Documents\Whylight\Papers`
and handwritten notes in `Documents\Whylight\Notes`. The library folder can be changed in Settings.

**Consequences.** A OneDrive-synced Documents folder is safe, because it only holds immutable PDFs.
`WHYLIGHT_DATA_DIR` and `WHYLIGHT_LIBRARY_DIR` override both locations, for tests.
