# 0001: Commands record row diffs, and undo replays them

**Context.** Every change must be undoable, survive restarts and leave the database identical after a
revert. Hand-writing `revert()` for each command doubles the code, and the bugs would show up as data loss.

**Decision.** A command only implements `apply()`. It writes through a `RowWriter`, which records the
before and after values of every changed column. The `CommandBus` stores those diffs in `op_log` in the same
transaction. `revert()` is one shared implementation that replays the diffs backwards.

**Consequences.**

- One tested implementation of undo and redo covers every command, including future plug-in commands.
- Per-item history is a query over the same log.
- Commands must never run write SQL directly. They receive a read-only view of the database plus the writer.
- Diffs store changed columns only, so undo doesn't touch columns that something else changed later.
- Undoing an import leaves the copied PDF on disk, so redo works.
