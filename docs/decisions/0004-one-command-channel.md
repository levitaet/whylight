# 0004: One typed channel for all commands

**Context.** Whylight needs dozens of small write operations. One IPC method for each means editing the
API, the preload, the handler and the command for every addition.

**Decision.** `window.whylight.run(name, input)` runs any command. `CommandMap` in `src/shared` types the
input and result of each name. Main keeps a registry that must implement every name to compile. Reads stay
explicit methods grouped by domain.

**Consequences.** A new command is one entry in `CommandMap` and one implementation. Main checks editable
columns against an allow-list, since types don't exist at runtime.
