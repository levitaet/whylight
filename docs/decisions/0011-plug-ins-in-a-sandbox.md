# 0011: Plug-ins run in an engine of their own

**Context.** Plug-ins should be able to add metadata sources, exporters, highlight kinds and templates. They
are other people's code next to someone's private notes, and the plan asks for permissions. A permission only
means something if the code can't go around it. Node's `vm` module and worker threads are not such a boundary,
and Electron's sandboxed pages have a network that must be blocked in many places.

**Decision.**

- **QuickJS, compiled to WebAssembly, runs each call** (`src/main/plugins/sandbox.ts`). The engine starts with
  the language and nothing else, so there is no list of things to block. A plug-in has exactly what it is
  handed: JSON in, JSON out, and for metadata sources one function that fetches text.
- **Nothing gets both notes and network.** Metadata sources may ask the hosts they list, but only learn a
  paper's title and ids. Exporters see notes and highlights, but have no network.
- **Permissions belong to what the user saw.** Turning a plug-in on stores what its manifest asked for at that
  moment. A version that asks for more is off again. This stays out of backups, so restoring one never turns
  on code on another computer.
- **Contents are data.** Highlight kinds and templates sit in the manifest and are added by one command, so
  they undo like anything else. Plug-ins have no other way to write.
- **Every call starts fresh.** There is no state between calls, and a call that loops or eats memory is
  stopped without harm to the next one.

**Consequences.**

- One more dependency, about 1 MB in the installer.
- Plug-ins can't use npm packages, unless their author bundles them into `main.js`.
- Calls run on the main thread, so a plug-in can hold the app up, at most 2 seconds at a time. If that ever
  matters, the sandbox can move to a worker without a change to the API.
- There is no API for panels or buttons. That would need a design of its own.
