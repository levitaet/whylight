import type { Migration } from './migration'

const OPTIONS = `tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3 4'`

/**
 * Indexes the first letters of words. Without it, marking matches of a half-typed word takes over a
 * second on 500 papers.
 */
export const prefixSearch: Migration = {
  version: 3,
  name: 'prefix-search',
  up: (db) => {
    db.exec(`
      DROP TABLE page_texts_fts;
      CREATE VIRTUAL TABLE page_texts_fts USING fts5(
        text, content = 'page_texts', content_rowid = 'id', ${OPTIONS}
      );
      INSERT INTO page_texts_fts (page_texts_fts) VALUES ('rebuild');

      DROP TABLE search_docs_fts;
      CREATE VIRTUAL TABLE search_docs_fts USING fts5(
        title, body, content = 'search_docs', content_rowid = 'id', ${OPTIONS}
      );
      INSERT INTO search_docs_fts (search_docs_fts) VALUES ('rebuild');`)
  }
}
