# Keeping a highlight on its words

You highlight a sentence in a preprint. Months later the published version comes out: other margins, two
columns instead of one, a rewritten introduction. The sentence is still there, on another page and in another
place. Where should the highlight go?

If it was saved as a rectangle, it now marks whatever text happens to be there. That is worse than losing it,
because it looks right. This is how Whylight handles it, and what I learned on the way.

## Three descriptions of one place

A PDF has no paragraphs or words, only instructions to draw letters at coordinates. So each highlight stores
its place in three ways, from precise to durable:

| Stored            | Example                                     | Good for                              | Breaks when             |
| ----------------- | ------------------------------------------- | ------------------------------------- | ----------------------- |
| **Rectangles**    | page 1, 64 × 500 to 251 × 510               | Drawing at once, without reading text | The layout changes      |
| **Text position** | page 1, characters 212 to 254               | Sorting, and checking the quote       | Text is added before it |
| **Quote**         | the words, and 32 characters on either side | Finding it in another file            | The words are rewritten |

In the same file, the rectangles are enough. The other two are for the day the file changes.

## Finding the words again

When a paper gets a new PDF, every highlight goes through the same steps:

1. **Still in the same place?** If the characters at the old position are the quote, and the rectangles are
   within 6 points of where they were, nothing moved.
2. **The same words elsewhere?** Search the whole document for the quote. If it appears more than once, the
   text around it decides, and then the distance to the old page. A quote under 12 characters only counts if
   its surroundings match too. Otherwise "the model" would match everywhere.
3. **Nearly the same words?** Look for the stretch of text with the smallest edit distance, and accept up to
   25% difference. That covers a changed number or a fixed typo.
4. **None of these?** The highlight becomes an _orphan_. It stays in the list with its quote and reason, and
   you can place it again by hand. It is never deleted, and never guessed.

The search ignores everything a new layout changes: spaces, line breaks, hyphens, capitals, and ligatures such
as "ﬁ". It works on a reduced copy of the text in which each character remembers where it came from.

Trying every position with an edit distance would be far too slow for a book. So the quote is cut into pieces
of 8 characters, and only places where one piece appears unchanged are compared in full.

## What was harder than expected

- **Two programs must read the same text.** The reader measures positions in one process, and another one
  indexes the document. Both have to ask pdf.js for text with exactly the same options, or every offset is
  slightly wrong. Those options now live in one shared constant.
- **A selection has more boxes than words.** The browser's own rectangles for a selection include boxes for
  whole elements, which gave stripes across the page. Measuring each piece of text by itself fixed it.
- **A PDF gives the width of a line, not of its letters.** When a highlight moves without a window open, the
  position of a word in its line has to be estimated. Treating letters as equally wide was off by up to 31
  points in a 10-point test line, about six letters. A small table of typical widths brought that to 1 point in
  Times and 6 in Helvetica.
- **Scans have no words.** There, a highlight is an area of the page, and only its page number can be checked.

## The same trick, twice

Importing from Zotero is the same problem. Zotero knows the words and a rectangle, but counts characters its
own way. So Whylight looks for the words on that page and uses the rectangle only to choose between equal
matches. If the words aren't there, the highlight becomes an area at the place Zotero saved.

## Where it is in the code

- [`locate-quote.ts`](../src/main/library/locate-quote.ts) finds a quote in a document
- [`relinker.ts`](../src/main/library/relinker.ts) moves the highlights of a paper to another file
- [`selection.ts`](../src/renderer/src/reader/selection.ts) turns a selection into the three descriptions
- [`place-annotations.ts`](../src/main/zotero/place-annotations.ts) places highlights from Zotero

The idea of storing several selectors comes from the
[Web Annotation Data Model](https://www.w3.org/TR/annotation-model/#selectors).
