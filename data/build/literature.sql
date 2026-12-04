PRAGMA user_version=1;
PRAGMA foreign_keys=ON;
CREATE TABLE authors (
    author_id TEXT PRIMARY KEY, name_pl TEXT NOT NULL, name_en TEXT NOT NULL,
    classification TEXT NOT NULL, description_pl TEXT, description_en TEXT, position INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE works (
    author_id TEXT REFERENCES authors, work_id TEXT NOT NULL, title_pl TEXT NOT NULL,
    title_en TEXT NOT NULL, legacy_work_id TEXT UNIQUE, position INTEGER NOT NULL,
    PRIMARY KEY(author_id,work_id)
) WITHOUT ROWID;
CREATE TABLE editions (
    author_id TEXT, work_id TEXT, edition_id TEXT, language TEXT NOT NULL, credit TEXT NOT NULL,
    license_url TEXT NOT NULL, source_url TEXT NOT NULL, name TEXT, legacy INTEGER NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY(author_id,work_id,edition_id), FOREIGN KEY(author_id,work_id) REFERENCES works
) WITHOUT ROWID;
CREATE TABLE divisions (
    author_id TEXT, work_id TEXT, edition_id TEXT, division_id TEXT, label TEXT NOT NULL, position INTEGER NOT NULL,
    PRIMARY KEY(author_id,work_id,edition_id,division_id), FOREIGN KEY(author_id,work_id,edition_id) REFERENCES editions
) WITHOUT ROWID;
CREATE TABLE passages (
    author_id TEXT NOT NULL, work_id TEXT NOT NULL, edition_id TEXT NOT NULL,
    division_id TEXT NOT NULL, ref TEXT NOT NULL, position INTEGER NOT NULL, text TEXT NOT NULL, segments TEXT NOT NULL,
    UNIQUE(author_id,work_id,edition_id,division_id,ref),
    FOREIGN KEY(author_id,work_id,edition_id,division_id) REFERENCES divisions
);
CREATE VIRTUAL TABLE literature_fts USING fts5(text, content='', tokenize='unicode61 remove_diacritics 2');
