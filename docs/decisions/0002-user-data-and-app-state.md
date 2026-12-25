# 0002: Only user data goes through commands

**Context.** The rule is "all writes go through commands". Taken literally, scrolling a page or finishing
a background job would land on the undo stack, and Ctrl+Z would undo the scroll instead of the highlight.

**Decision.** Commands own everything the user would call _their work_. App state (settings, reading
positions, sittings, the job queue) and derived data (page text, search indexes) are written by small
dedicated stores. The table groups are listed in [DATABASE.md](../DATABASE.md).

**Consequences.** Ctrl+Z always does something meaningful. Metadata found by a background lookup is user
data, so it is a command and can be undone. How a lookup is going (`papers.metadata_state` while nothing
was found) is app state: undoing "nothing was found" would mean nothing.
