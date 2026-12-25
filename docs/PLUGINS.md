# Plug-ins

A plug-in can add:

- a **metadata source**, which looks up papers somewhere Whylight doesn't
- **exporters**, which write papers and highlights in another text format
- **highlight kinds** and **report templates**

To install one, open **Settings › Plug-ins › Open plug-ins folder** and copy its folder there. It is off until
you turn it on, and Whylight first says what it will be able to do.

Two working examples are in [`examples/plugins`](../examples/plugins): `ris` (an exporter) and `inspire-hep`
(a metadata source).

## What a plug-in can and can't do

Plug-ins run in a JavaScript engine of their own ([decision 0011](decisions/0011-plug-ins-in-a-sandbox.md)).
It has the language and nothing else: no files, no Node, no window, no timers, no imports.

|                 | Gets                                                 | Network                         |
| --------------- | ---------------------------------------------------- | ------------------------------- |
| Metadata source | A paper's title, DOI and arXiv id                    | Only the `https` hosts it lists |
| Exporter        | The papers being exported, with highlights and notes | None                            |

So no part of a plug-in has both your notes and a network. If a new version asks for more than you allowed, it
is off until you allow that too. What you allowed stays on this computer and isn't in backups.

Limits per call: 2 seconds of computing, 256 MB of memory and 20 requests.

## plugin.json

The folder has the same name as `id`.

```json
{
  "id": "my-plugin",
  "api": 1,
  "name": "My plug-in",
  "version": "1.0.0",
  "description": "One sentence about what it does.",
  "permissions": { "hosts": ["api.example.org"], "papers": true },
  "metadataSource": true,
  "exporters": [{ "id": "ris", "name": "RIS", "extension": "ris" }],
  "highlightKinds": [
    {
      "name": "Precedent",
      "color": "#4a6fa5",
      "icon": "flag",
      "hint": "Which case does it follow?"
    }
  ],
  "reportTemplates": [{ "name": "Case brief", "body": "# {{title}}\n\n{{highlights}}" }]
}
```

- Everything after `description` is optional.
- `hosts` are exact, public host names. `papers` is needed for exporters.
- `extension` is one of `bib`, `csv`, `enw`, `json`, `md`, `opml`, `org`, `ris`, `tex`, `tsv`, `txt`, `xml`,
  `yaml`.
- Kinds and templates are added when the plug-in is turned on, as one change you can undo. Names that exist
  already are left alone, and they stay when it is turned off, because highlights may use them.

## main.js

Needed for a metadata source or exporters. It is one ES module without imports.

```js
export const metadataSource = {
  // Return a record, or null when the paper is unknown.
  async lookup({ doi, arxivId, arxivVersion }) {},
  // Return a list of records, best first.
  async search(title) {}
}

export const exporters = {
  // By the id in plugin.json. Return the text of the file.
  ris(papers) {}
}
```

`fetchText(url)` answers with the text, or `null` for "not found" (404). It fails when the host isn't allowed,
can't be reached or answers with an error. Requests to one host are a second apart, and redirects aren't
followed.

### A record

Only `id` is required: the paper's id at your source. Leave out what you don't know. Whylight cleans the text,
drops values of the wrong type, and shows where each value came from.

```js
{
  id: '451647',
  title: '…', subtitle: '…', abstract: '…',
  year: 1998, publishedOn: '1998-01-15',
  volume: '2', issue: '2', pages: '231-252', publisher: '…',
  doi: '10.4310/…', arxivId: 'hep-th/9711200', arxivVersion: 3,
  isbn: '…', url: '…', openAccessUrl: '…',
  language: 'en', paperType: 'journal', keywords: 'one, two', citationCount: 12,
  authors: [{ name: 'Ada Moreno', affiliation: '…', orcid: '…' }], // or just names
  venue: { name: '…', abbreviation: '…', type: 'journal', issn: '…' }
}
```

A venue's `type` is `conference`, `journal`, `preprint`, `workshop`, `book` or `other`. Values from plug-ins
fill gaps. They never replace what a built-in source or you said.

### A paper, for exporters

`ExportedPaper` in [`src/shared/plugins.ts`](../src/shared/plugins.ts) lists every field.

## When something is wrong

Settings shows why a plug-in can't be used, such as a missing field in `plugin.json`. Errors from an exporter
appear when you export. A metadata source that fails is skipped, like any source that doesn't answer.
