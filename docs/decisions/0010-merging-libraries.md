# 0010: Merging two libraries

**Context.** Reading on two computers gives two libraries that both changed. Neither knows the other, there
is no server, and a backup file is the only thing that travels. The merge should ask as little as possible,
lose nothing, and be one step to undo.

**Decision.**

- **The undo log is the version history.** Every change to a row is already logged with the state before it,
  so each library can list the versions a row went through. The last version that both have seen is the
  common starting point. If only one side moved on from it, that side is right. If both did, their fields are
  compared with the starting point one by one, so a status set on the laptop and a takeaway written on the
  desktop end up in the same paper.
- **Ask only about what the user wrote or decided.** Reasons, notes, statuses, names and hand-typed metadata
  become a question when both sides changed them. The newer value is suggested. Everything else, such as a
  citation count, takes the newer value. A deletion never wins by itself over a change.
- **The merged row remembers both sides.** The other library's version is written first and the result on
  top, in the same operation. The log then shows that this library has seen that version, so merging again,
  or back in the other direction, doesn't repeat the question.
- **The same thing can have two ids.** A paper added on both computers is recognized by its PDF, DOI or arXiv
  id, a tag by its name, and so on (`same-thing.ts`). Everything that refers to it moves to the id this
  library uses.
- **It is a command.** The preview runs the same command and rolls it back, so it can't disagree with the
  real merge. Undo treats it like any other step.

**Consequences.**

- Timestamps identify versions, not just order them. Two edits of the same row in the same millisecond on
  two computers would be mistaken for one.
- Wrong clocks can only change which value is _suggested_, not what counts as a conflict.
- Undo history isn't merged: each computer can undo only its own work, and the merge.
- A highlight added on one side to a paper that the other side deleted goes to the trash with the paper.
