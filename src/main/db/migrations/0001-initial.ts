import type { Migration } from './migration'

const userTable = (name: string, columns: string): string => `
  CREATE TABLE ${name} (
    id TEXT PRIMARY KEY,
    ${columns.trim()},
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );`

const USER_TABLES = [
  userTable(
    'venues',
    `name TEXT NOT NULL,
    abbreviation TEXT,
    type TEXT,
    aliases TEXT NOT NULL DEFAULT '[]',
    publisher TEXT,
    issn TEXT,
    website TEXT,
    rank TEXT,
    notes TEXT`
  ),
  userTable(
    'people',
    `name TEXT NOT NULL,
    family_name TEXT,
    name_variants TEXT NOT NULL DEFAULT '[]',
    orcid TEXT,
    dblp_id TEXT,
    openalex_id TEXT,
    homepage TEXT,
    affiliation TEXT,
    notes TEXT`
  ),
  userTable(
    'papers',
    `title TEXT,
    subtitle TEXT,
    abstract TEXT,
    year INTEGER,
    published_on TEXT,
    venue_id TEXT REFERENCES venues (id),
    volume TEXT,
    issue TEXT,
    pages TEXT,
    publisher TEXT,
    doi TEXT,
    arxiv_id TEXT,
    arxiv_version INTEGER,
    isbn TEXT,
    url TEXT,
    open_access_url TEXT,
    language TEXT,
    paper_type TEXT,
    keywords TEXT,
    citation_count INTEGER,
    citation_count_at TEXT,
    citation_key TEXT,
    author_order TEXT NOT NULL DEFAULT 'unknown',
    metadata_state TEXT NOT NULL DEFAULT 'pending',
    status TEXT NOT NULL DEFAULT 'inbox',
    status_reason TEXT,
    depth TEXT,
    importance INTEGER,
    keep_copy INTEGER NOT NULL DEFAULT 0,
    found_via TEXT,
    recommended_by TEXT,
    why_now TEXT,
    historical_context TEXT`
  ),
  userTable(
    'files',
    `paper_id TEXT REFERENCES papers (id),
    kind TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    fingerprint TEXT,
    file_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    page_count INTEGER NOT NULL,
    has_text INTEGER NOT NULL,
    is_primary INTEGER NOT NULL DEFAULT 1`
  ),
  userTable(
    'paper_authors',
    `paper_id TEXT NOT NULL REFERENCES papers (id),
    person_id TEXT NOT NULL REFERENCES people (id),
    position INTEGER NOT NULL,
    printed_name TEXT NOT NULL,
    affiliation TEXT,
    is_corresponding INTEGER NOT NULL DEFAULT 0,
    is_equal_contribution INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'field_sources',
    `paper_id TEXT NOT NULL REFERENCES papers (id),
    field TEXT NOT NULL,
    source TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    locked INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'metadata_records',
    `paper_id TEXT NOT NULL REFERENCES papers (id),
    source TEXT NOT NULL,
    external_id TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    raw TEXT NOT NULL`
  ),
  userTable(
    'read_throughs',
    `paper_id TEXT NOT NULL REFERENCES papers (id),
    number INTEGER NOT NULL,
    name TEXT,
    purpose TEXT,
    depth TEXT,
    finished_at TEXT,
    takeaway TEXT,
    cite_for TEXT,
    next_steps TEXT`
  ),
  userTable(
    'highlight_kinds',
    `name TEXT NOT NULL,
    icon TEXT NOT NULL,
    color TEXT NOT NULL,
    hint TEXT NOT NULL,
    shortcut TEXT,
    position INTEGER NOT NULL,
    is_retired INTEGER NOT NULL DEFAULT 0,
    is_question INTEGER NOT NULL DEFAULT 0,
    show_badge INTEGER NOT NULL DEFAULT 1`
  ),
  userTable(
    'highlights',
    `paper_id TEXT NOT NULL REFERENCES papers (id),
    file_id TEXT NOT NULL REFERENCES files (id),
    read_through_id TEXT NOT NULL REFERENCES read_throughs (id),
    kind_id TEXT NOT NULL REFERENCES highlight_kinds (id),
    type TEXT NOT NULL,
    anchors TEXT NOT NULL,
    page INTEGER NOT NULL,
    sort_offset REAL NOT NULL,
    quote_exact TEXT NOT NULL,
    quote_prefix TEXT NOT NULL,
    quote_suffix TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    paraphrase TEXT,
    transcription TEXT,
    color TEXT,
    importance INTEGER,
    anchor_state TEXT NOT NULL DEFAULT 'attached',
    question_status TEXT,
    answer TEXT,
    answered_at TEXT`
  ),
  userTable(
    'projects',
    `name TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    color TEXT,
    deadline TEXT`
  ),
  userTable(
    'notes',
    `paper_id TEXT REFERENCES papers (id),
    project_id TEXT REFERENCES projects (id),
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT ''`
  ),
  userTable(
    'project_papers',
    `project_id TEXT NOT NULL REFERENCES projects (id),
    paper_id TEXT NOT NULL REFERENCES papers (id),
    role TEXT,
    note TEXT,
    position INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'collections',
    `name TEXT NOT NULL,
    parent_id TEXT REFERENCES collections (id),
    position INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'collection_papers',
    `collection_id TEXT NOT NULL REFERENCES collections (id),
    paper_id TEXT NOT NULL REFERENCES papers (id),
    note TEXT,
    position INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'tags',
    `name TEXT NOT NULL,
    color TEXT`
  ),
  userTable(
    'paper_tags',
    `paper_id TEXT NOT NULL REFERENCES papers (id),
    tag_id TEXT NOT NULL REFERENCES tags (id)`
  ),
  userTable(
    'highlight_tags',
    `highlight_id TEXT NOT NULL REFERENCES highlights (id),
    tag_id TEXT NOT NULL REFERENCES tags (id)`
  ),
  userTable(
    'custom_fields',
    `name TEXT NOT NULL,
    type TEXT NOT NULL,
    options TEXT NOT NULL DEFAULT '[]',
    position INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'custom_values',
    `field_id TEXT NOT NULL REFERENCES custom_fields (id),
    paper_id TEXT NOT NULL REFERENCES papers (id),
    value TEXT,
    highlight_id TEXT REFERENCES highlights (id)`
  ),
  userTable(
    'link_types',
    `name TEXT NOT NULL,
    inverse_name TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0`
  ),
  userTable(
    'links',
    `type_id TEXT NOT NULL REFERENCES link_types (id),
    from_type TEXT NOT NULL,
    from_id TEXT NOT NULL,
    to_type TEXT NOT NULL,
    to_id TEXT NOT NULL,
    note TEXT`
  ),
  userTable(
    'saved_searches',
    `name TEXT NOT NULL,
    query TEXT NOT NULL`
  ),
  userTable(
    'matrices',
    `name TEXT NOT NULL,
    paper_source TEXT NOT NULL,
    columns TEXT NOT NULL`
  ),
  userTable(
    'clips',
    `file_id TEXT NOT NULL REFERENCES files (id),
    page INTEGER NOT NULL,
    rect TEXT NOT NULL,
    transcription TEXT NOT NULL DEFAULT ''`
  ),
  userTable(
    'clip_placements',
    `clip_id TEXT NOT NULL REFERENCES clips (id),
    paper_id TEXT NOT NULL REFERENCES papers (id),
    highlight_id TEXT REFERENCES highlights (id)`
  ),
  userTable(
    'report_templates',
    `name TEXT NOT NULL,
    body TEXT NOT NULL`
  )
]

const INDEXES = `
  CREATE INDEX papers_doi ON papers (doi);
  CREATE INDEX papers_arxiv ON papers (arxiv_id);
  CREATE INDEX papers_venue ON papers (venue_id);
  CREATE INDEX files_paper ON files (paper_id);
  CREATE INDEX files_hash ON files (sha256);
  CREATE INDEX files_fingerprint ON files (fingerprint);
  CREATE INDEX paper_authors_paper ON paper_authors (paper_id, position);
  CREATE INDEX paper_authors_person ON paper_authors (person_id);
  CREATE INDEX metadata_records_paper ON metadata_records (paper_id);
  CREATE INDEX read_throughs_paper ON read_throughs (paper_id);
  CREATE INDEX highlights_paper ON highlights (paper_id, page, sort_offset);
  CREATE INDEX highlights_file ON highlights (file_id);
  CREATE INDEX notes_paper ON notes (paper_id);
  CREATE INDEX notes_project ON notes (project_id);
  CREATE INDEX project_papers_paper ON project_papers (paper_id);
  CREATE INDEX collection_papers_paper ON collection_papers (paper_id);
  CREATE INDEX paper_tags_tag ON paper_tags (tag_id);
  CREATE INDEX highlight_tags_tag ON highlight_tags (tag_id);
  CREATE INDEX links_from ON links (from_id);
  CREATE INDEX links_to ON links (to_id);
  CREATE INDEX clips_file ON clips (file_id);
  CREATE INDEX clip_placements_paper ON clip_placements (paper_id);

  -- Uniqueness only counts for rows that aren't deleted.
  CREATE UNIQUE INDEX field_sources_one ON field_sources (paper_id, field) WHERE deleted_at IS NULL;
  CREATE UNIQUE INDEX project_papers_one ON project_papers (project_id, paper_id) WHERE deleted_at IS NULL;
  CREATE UNIQUE INDEX collection_papers_one ON collection_papers (collection_id, paper_id) WHERE deleted_at IS NULL;
  CREATE UNIQUE INDEX tags_one ON tags (name COLLATE NOCASE) WHERE deleted_at IS NULL;
  CREATE UNIQUE INDEX paper_tags_one ON paper_tags (paper_id, tag_id) WHERE deleted_at IS NULL;
  CREATE UNIQUE INDEX highlight_tags_one ON highlight_tags (highlight_id, tag_id) WHERE deleted_at IS NULL;
  CREATE UNIQUE INDEX custom_values_one ON custom_values (paper_id, field_id) WHERE deleted_at IS NULL;`

const UNDO_LOG = `
  CREATE TABLE op_log (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    command TEXT NOT NULL,
    label TEXT NOT NULL,
    changes TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'applied' CHECK (state IN ('applied', 'undone', 'discarded')),
    created_at TEXT NOT NULL
  );
  CREATE INDEX op_log_state ON op_log (state, seq);

  CREATE TABLE op_log_rows (
    seq INTEGER NOT NULL REFERENCES op_log (seq) ON DELETE CASCADE,
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    PRIMARY KEY (row_id, table_name, seq)
  ) WITHOUT ROWID;`

// App state rows disappear with the row they describe, so undoing an import is never blocked.
const APP_STATE = `
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE reading_positions (
    file_id TEXT PRIMARY KEY REFERENCES files (id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    top REAL NOT NULL,
    scale TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE sittings (
    id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL REFERENCES papers (id) ON DELETE CASCADE,
    read_through_id TEXT REFERENCES read_throughs (id) ON DELETE CASCADE,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    active_seconds INTEGER NOT NULL,
    first_page INTEGER NOT NULL,
    last_page INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX sittings_paper ON sittings (paper_id, started_at);

  CREATE TABLE jobs (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    label TEXT NOT NULL,
    payload TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('pending', 'running', 'waiting', 'failed', 'done')),
    attempts INTEGER NOT NULL DEFAULT 0,
    run_after TEXT NOT NULL,
    error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX jobs_state ON jobs (state, run_after);`

const FTS_OPTIONS = `tokenize = 'unicode61 remove_diacritics 2'`

const SEARCH = `
  CREATE TABLE page_texts (
    id INTEGER PRIMARY KEY,
    file_id TEXT NOT NULL REFERENCES files (id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    text TEXT NOT NULL,
    UNIQUE (file_id, page)
  );
  CREATE VIRTUAL TABLE page_texts_fts USING fts5(
    text, content = 'page_texts', content_rowid = 'id', ${FTS_OPTIONS}
  );
  CREATE TRIGGER page_texts_insert AFTER INSERT ON page_texts BEGIN
    INSERT INTO page_texts_fts (rowid, text) VALUES (NEW.id, NEW.text);
  END;
  CREATE TRIGGER page_texts_delete AFTER DELETE ON page_texts BEGIN
    INSERT INTO page_texts_fts (page_texts_fts, rowid, text) VALUES ('delete', OLD.id, OLD.text);
  END;

  CREATE TABLE search_docs (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    paper_id TEXT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    UNIQUE (entity_id, entity_type)
  );
  CREATE VIRTUAL TABLE search_docs_fts USING fts5(
    title, body, content = 'search_docs', content_rowid = 'id', ${FTS_OPTIONS}
  );
  CREATE TRIGGER search_docs_insert AFTER INSERT ON search_docs BEGIN
    INSERT INTO search_docs_fts (rowid, title, body) VALUES (NEW.id, NEW.title, NEW.body);
  END;
  CREATE TRIGGER search_docs_delete AFTER DELETE ON search_docs BEGIN
    INSERT INTO search_docs_fts (search_docs_fts, rowid, title, body)
    VALUES ('delete', OLD.id, OLD.title, OLD.body);
  END;

  CREATE VIRTUAL TABLE page_terms USING fts5vocab('page_texts_fts', 'row');
  CREATE VIRTUAL TABLE doc_terms USING fts5vocab('search_docs_fts', 'row');`

interface IndexedTable {
  table: string
  entityType: string
  paperId: string
  title: string[]
  body: string[]
}

/** Keeps `search_docs` in step with a user table through every insert, update, undo and restore. */
function searchTriggers({ table, entityType, paperId, title, body }: IndexedTable): string {
  const joined = (columns: string[]): string =>
    columns.length === 0
      ? `''`
      : columns.map((column) => `coalesce(NEW.${column}, '')`).join(` || ' ' || `)
  const add = `
    INSERT INTO search_docs (entity_type, entity_id, paper_id, title, body)
    SELECT '${entityType}', NEW.id, ${paperId}, ${joined(title)}, ${joined(body)}
    WHERE NEW.deleted_at IS NULL;`
  const remove = `
    DELETE FROM search_docs WHERE entity_id = OLD.id AND entity_type = '${entityType}';`
  return `
  CREATE TRIGGER ${table}_search_insert AFTER INSERT ON ${table} BEGIN ${add} END;
  CREATE TRIGGER ${table}_search_update AFTER UPDATE ON ${table} BEGIN ${remove} ${add} END;
  CREATE TRIGGER ${table}_search_delete AFTER DELETE ON ${table} BEGIN ${remove} END;`
}

const SEARCH_TRIGGERS = [
  {
    table: 'papers',
    entityType: 'paper',
    paperId: 'NEW.id',
    title: ['title', 'subtitle'],
    body: ['abstract', 'keywords', 'doi', 'arxiv_id', 'citation_key']
  },
  {
    table: 'paper_authors',
    entityType: 'author',
    paperId: 'NEW.paper_id',
    title: ['printed_name'],
    body: []
  },
  {
    table: 'highlights',
    entityType: 'highlight',
    paperId: 'NEW.paper_id',
    title: ['quote_exact'],
    body: ['reason', 'paraphrase', 'answer', 'transcription']
  },
  {
    table: 'notes',
    entityType: 'note',
    paperId: 'NEW.paper_id',
    title: ['title'],
    body: ['body']
  },
  {
    table: 'clips',
    entityType: 'clip',
    paperId: '(SELECT paper_id FROM files WHERE id = NEW.file_id)',
    title: [],
    body: ['transcription']
  }
].map(searchTriggers)

export const initial: Migration = {
  version: 1,
  name: 'initial',
  up: (db) => {
    db.exec([...USER_TABLES, INDEXES, UNDO_LOG, APP_STATE, SEARCH, ...SEARCH_TRIGGERS].join('\n'))
  }
}
