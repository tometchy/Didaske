#!/usr/bin/env python3
"""Measure standalone SQLite/FTS edition fixtures against a local Didaske snapshot."""

import gzip
import hashlib
import json
import shutil
import sqlite3
import statistics
import sys
import tempfile
import time
from contextlib import closing
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SCHEMA = (ROOT / 'data/build/schema.sql').read_text()
SEARCH = json.loads((ROOT / 'app/src/queries.json').read_text())['search']


def readonly(path):
    return sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)


def bible_rows(source):
    return source.execute("""
        SELECT target, chapter, verse, text, normalized FROM search_documents
        WHERE kind = 'verse' AND source = 'KJV' ORDER BY target, chapter, verse
    """).fetchall()


def literary_rows(source):
    # Pair passages in deterministic varied combinations. This retains real
    # Greek vocabulary and byte lengths while producing a synthetic long work.
    pool = source.execute("""
        SELECT text, normalized FROM search_documents
        WHERE kind = 'fathers' AND source = 'Ignatius' ORDER BY target, chapter, verse
    """).fetchall()
    rows = []
    for i in range(1000):
        first = pool[i % len(pool)]
        second = pool[(i // len(pool) + i * 7) % len(pool)]
        rows.append(('work', i // 10 + 1, i % 10 + 1,
                     first[0] + ' ' + second[0], first[1] + ' ' + second[1]))
    return rows


def build_package(path, source, kind, rows):
    with closing(sqlite3.connect(path)) as db:
        db.executescript(SCHEMA)
        if kind == 'verse':
            db.execute("INSERT INTO sources VALUES ('fixture','en','Fixture','bible','','','','{}')")
            db.executemany('INSERT INTO books VALUES (?,?,?,?,?)',
                           source.execute('SELECT * FROM books ORDER BY position'))
            db.executemany("INSERT INTO source_books VALUES ('fixture',?)",
                           [(book,) for book in sorted({row[0] for row in rows})])
            db.executemany("INSERT INTO verses VALUES ('fixture',?,?,?,?)", [row[:4] for row in rows])
        else:
            db.execute("INSERT INTO fathers_works VALUES ('work','Fixture',1)")
            db.executemany('INSERT INTO fathers_passages VALUES (?,?,?,?)', [row[:4] for row in rows])
        db.executemany("""
            INSERT INTO search_documents(kind,source,target,chapter,verse,text,normalized)
            VALUES (?,'fixture',?,?,?,?,?)
        """, [(kind, *row) for row in rows])
        db.execute("INSERT INTO corpus_fts(corpus_fts) VALUES ('rebuild')")
        db.execute("INSERT INTO corpus_fts(corpus_fts,rank) VALUES ('integrity-check',1)")
        if db.execute('PRAGMA foreign_key_check').fetchone():
            raise ValueError('Package foreign keys failed')
        db.commit()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def measure(directory, source, kind, rows, term):
    original = directory / (kind + '.sqlite3')
    packed = original.with_suffix('.gz')
    restored = original.with_suffix('.restored')
    start = time.perf_counter()
    build_package(original, source, kind, rows)
    with original.open('rb') as src, packed.open('wb') as out:
        with gzip.GzipFile(filename='', fileobj=out, mode='wb', compresslevel=9, mtime=0) as writer:
            shutil.copyfileobj(src, writer)
    sha = digest(original)
    built = time.perf_counter()
    with gzip.open(packed, 'rb') as src, restored.open('wb') as dest:
        shutil.copyfileobj(src, dest)
    if digest(restored) != sha:
        raise ValueError('Round-trip checksum mismatch')
    verified = time.perf_counter()
    with closing(readonly(restored)) as db:
        if db.execute('SELECT count(*) FROM search_documents').fetchone()[0] != len(rows):
            raise ValueError('Restored package is incomplete')
        start_search = time.perf_counter()
        expected = db.execute(SEARCH, [term]).fetchall()
        first_ms = (time.perf_counter() - start_search) * 1000
        if not expected or any(hit[1] != 'fixture' for hit in expected):
            raise ValueError('Offline search failed')
        timings = []
        for _ in range(11):
            start_search = time.perf_counter()
            hits = db.execute(SEARCH, [term]).fetchall()
            timings.append((time.perf_counter() - start_search) * 1000)
            if hits != expected:
                raise ValueError('Search results changed')
    return {
        'documents': len(rows), 'textBytes': sum(len(row[3].encode()) for row in rows),
        'sqliteBytes': original.stat().st_size, 'gzipBytes': packed.stat().st_size, 'sha256': sha,
        'buildAndGzipSeconds': round(built - start, 3), 'inflateAndVerifyMs': round((verified - built) * 1000, 2),
        'query': term, 'returnedHits': len(expected), 'firstSearchMs': round(first_ms, 2),
        'warmMedianSearchMs': round(statistics.median(timings), 2),
    }


def main():
    snapshot = ROOT / 'build/content.sqlite3'
    with tempfile.TemporaryDirectory() as tmp, closing(readonly(snapshot)) as source:
        bible = measure(Path(tmp), source, 'verse', bible_rows(source), 'mercy')
        literature = measure(Path(tmp), source, 'fathers', literary_rows(source), 'θεο*')
    growth = []
    for editions in (10, 20):
        growth.append({
            'bibleEditions': editions, 'literaryWorks': 100,
            'extraSqliteBytes': editions * bible['sqliteBytes'] + 100 * literature['sqliteBytes'],
            'extraGzipBytes': editions * bible['gzipBytes'] + 100 * literature['gzipBytes'],
        })
    print(json.dumps({'python': sys.version.split()[0], 'sqlite': sqlite3.sqlite_version,
                      'bible': bible, 'literature': literature, 'projectedIndependentPackages': growth},
                     indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
