# 0008: Search in SQLite, filters in code

**Context.** Search must cover papers, pages, highlights and notes, forgive typos, combine with filters that
show counts, and answer in under 300 ms on 500 papers.

**Decision.** SQLite's FTS5 finds and ranks text. Migration 3 also indexes the first letters of words, because
marking the matches of a half-typed word took over a second without it. When no word in the library matches,
similar ones are looked up in the index's own vocabulary, and the page says so.

Filters are entries in one list (`src/main/search/facets.ts`): SQL for who has which value, and how values are
named. The filter itself runs in code over ids, so every combination and count uses the same few lines. A count
is the number of papers you would see with that value chosen. Different filters combine with "and". Two values
of a filter that an item can only have once, such as year or kind, mean "either".

**Consequences.** A new filter is one more entry. All ids are read on every search, which takes about 50 ms with
500 papers and 10,000 highlights and will need another look at ten times that. `tests/unit/search-speed.test.ts` guards the
limit.
