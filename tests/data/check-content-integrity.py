#!/usr/bin/env python3
"""Verify a built SQLite snapshot against the independent frozen source reference."""
import argparse
import hashlib
import itertools
import json
import platform
import sqlite3
import subprocess
import sys
import time
from pathlib import Path
from zipfile import ZipFile
from contract import TABLES, canonical
from tag_reference import TAG_TABLES, check_tag_rows

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'data/build'))
from family35 import EDITIONS, read_edition

from lxx import manifest as lxx_manifest, read_edition as read_lxx, introduction as lxx_introduction

ADDED = "('F35-GRC','F35-ENG','LXX')"
# The frozen legacy export predates these editions. Verify the added source
# rows independently of the importer, including both committed archives.
FAMILY_SOURCES = {
    'F35-GRC': ('grc', 'Family 35 — Greek New Testament', 'grcf35',
                'Copyright © 2020 Wilbur N. Pickering; Dwayne Green and Robert A. Boyd; eBible.org/grcf35; CC BY-NC-ND 4.0.'),
    'F35-ENG': ('en', 'Family 35 — New Testament with Commentary', 'engf35',
                'Copyright © 2016 Wilbur N. Pickering, second edition; eBible.org/engf35; CC BY-SA 4.0.'),
}


def check_family_sources(db, repo):
    if FAMILY_SOURCES.keys() != EDITIONS.keys():
        raise ValueError('Family 35 sources differ from the expected editions')
    for edition, (language, name, stem, attribution) in FAMILY_SOURCES.items():
        usfx = f'input-raw/f35/{stem}_usfx.zip'
        vpl = f'input-raw/f35/{stem}_vpl.zip'
        row = db.execute('SELECT language,name,kind,locator,sha256,attribution,metadata FROM sources WHERE source_id=?',
                         (edition,)).fetchone()
        expected = (language, name, 'bible', usfx, hashlib.sha256((repo / usfx).read_bytes()).hexdigest(), attribution)
        metadata = {'referenceArchive': vpl, 'referenceSha256': hashlib.sha256((repo / vpl).read_bytes()).hexdigest()}
        if not row or row[:-1] != expected or json.loads(row[-1]) != metadata:
            raise ValueError(f'{edition}: sources differ from edition attribution or archive metadata')


def check(db_path, reference, expected_hash, tags_dir):
    started = time.monotonic()
    actual_digest = hashlib.sha256(reference.read_bytes()).hexdigest()
    if actual_digest != expected_hash:
        raise ValueError('Golden reference SHA-256 mismatch')
    db = sqlite3.connect(db_path.resolve().as_uri() + '?mode=ro', uri=True)
    if db.execute('PRAGMA user_version').fetchone() != (1,):
        raise ValueError('Unsupported snapshot version')
    repo = Path(__file__).resolve().parents[2]
    check_family_sources(db, repo)
    if db.execute('PRAGMA quick_check').fetchall() != [('ok',)] or db.execute('PRAGMA foreign_key_check').fetchone():
        raise ValueError('SQLite page/foreign-key verification failed')
    counts = {}
    with ZipFile(reference) as archive:
        names = sorted(['manifest.json', *(k + '.jsonl' for k in TABLES)])
        if sorted(archive.namelist()) != names:
            raise ValueError('Unexpected golden archive members')
        meta = json.loads(archive.read('manifest.json'))
        if meta['version'] != 1 or set(meta['tables']) != set(TABLES):
            raise ValueError('Unexpected golden reference format')
        for table, (width, fields) in TABLES.items():
            cols = fields.split()
            expected = meta['tables'][table]
            if expected['fields'] != cols:
                raise ValueError(f'{table}: unexpected golden fields')
            if table in TAG_TABLES:
                continue
            select = 'SELECT ' + ','.join(cols) + ' FROM ' + table
            if table == 'navigation':
                select = 'SELECT DISTINCT book_id,chapter,verse FROM verses WHERE source_id NOT IN ' + ADDED
            else:
                db_cols = [r[1] for r in db.execute(f'PRAGMA table_info({table})')]
                if set(db_cols) != set(cols) - {'rowid'}:
                    raise ValueError(f'{table}: unexpected SQLite column set')
            if table in ('sources', 'source_books', 'verses', 'verse_runs', 'verse_footnotes'):
                select += ' WHERE source_id NOT IN ' + ADDED
            elif table == 'books':
                select += " WHERE book_id NOT LIKE 'LXX-%'"
            elif table == 'search_documents':
                select += ' WHERE source NOT IN ' + ADDED
            rows = db.execute(select + ' ORDER BY ' + ','.join(cols[:width]))
            checksum = hashlib.sha256()
            count = 0
            with archive.open(table+'.jsonl') as source:
                for ref, actual in itertools.zip_longest(source, rows):
                    # Every record hash includes its typed key and all values. The ZIP
                    # SHA pins the independently exported ordered keys and member data.
                    if ref is None or actual is None or not ref.endswith(
                            hashlib.sha256(canonical(actual).encode()).hexdigest().encode() + b'"]\n'):
                        key = list(actual[:width]) if actual else json.loads(ref)[:-1]
                        raise ValueError(f'{table} differs at record {count + 1}, key {key}')
                    count += 1
                    checksum.update(ref)
            if count != expected['count'] or checksum.hexdigest() != expected['sha256']:
                raise ValueError(f'{table}: golden member checksum/count mismatch')
            counts[table] = count
    counts.update(check_tag_rows(db, tags_dir))
    # Verify each added edition against its local USFX and VPL archives without
    # replacing or regenerating the frozen independent legacy reference.
    import unicodedata
    for edition in EDITIONS:
        expected = read_edition(repo, edition)
        verses = sorted((b,c,v,t) for b,c,v,t,_,_ in expected)
        if db.execute('SELECT book_id,chapter,verse,text FROM verses WHERE source_id=? ORDER BY book_id,chapter,verse', (edition,)).fetchall() != verses:
            raise ValueError(f'{edition}: verses differ from source')
        for table, index in [('verse_runs', 4), ('verse_footnotes', 5)]:
            width, fields = TABLES[table]
            expected_rows = sorted((edition,*row[:3],*item) for row in expected for item in row[index])
            actual_rows = db.execute('SELECT ' + ','.join(fields.split()) + ' FROM ' + table + ' WHERE source_id=? ORDER BY ' + ','.join(fields.split()[:width]), (edition,)).fetchall()
            if actual_rows != expected_rows:
                raise ValueError(f'{edition}: {table} differs from source')
        if db.execute('SELECT book_id FROM source_books WHERE source_id=? ORDER BY book_id',(edition,)).fetchall() != [(book,) for book in sorted({row[0] for row in verses})]:
            raise ValueError(f'{edition}: source_books differs')
        expected_search = [('verse',b,c,v,t,''.join(ch for ch in unicodedata.normalize('NFD',t.lower()) if unicodedata.category(ch)!='Mn').replace('ł','l').replace('ς','σ')) for b,c,v,t in verses]
        if db.execute("SELECT kind,target,chapter,verse,text,normalized FROM search_documents WHERE source=? ORDER BY target,chapter,verse",(edition,)).fetchall() != expected_search:
            raise ValueError(f'{edition}: search_documents differs')
        counts[edition] = len(verses)
    # Keep the frozen legacy corpus and Family 35 checks intact. Verify the
    # newly namespaced edition against the byte-pinned 52-book source.
    edition = lxx_manifest(repo)
    verses = sorted(read_lxx(repo))
    lxx_books = sorted((b['id'], b['abbr'], b['name_en'], b['name_pl'], i)
                       for i, b in enumerate(edition['books'], 67))
    if db.execute("SELECT book_id,abbr,name_en,name_pl,position FROM books WHERE book_id LIKE 'LXX-%' ORDER BY book_id").fetchall() != lxx_books:
        raise ValueError('LXX book identities differ from manifest')
    if db.execute("SELECT book_id,chapter,verse,text FROM verses WHERE source_id='LXX' ORDER BY book_id,chapter,verse").fetchall() != verses:
        raise ValueError('LXX verses differ from pinned source')
    if db.execute("SELECT book_id FROM source_books WHERE source_id='LXX' ORDER BY book_id").fetchall() != [(book[0],) for book in lxx_books]:
        raise ValueError('LXX source_books mismatch')
    if db.execute("SELECT count(*) FROM verses WHERE (source_id='LXX') != (book_id LIKE 'LXX-%')").fetchone() != (0,):
        raise ValueError('LXX and other versification namespaces overlap')
    locator = 'input-raw/lxx/manifest.json'
    lxx_source = ('grc', 'Septuagint — Brenton', 'bible', locator,
                  hashlib.sha256((repo / locator).read_bytes()).hexdigest(),
                  'Brenton Greek Septuagint, eBible.org/grcbrent, public domain; native verse numbering.')
    row = db.execute("SELECT language,name,kind,locator,sha256,attribution,metadata FROM sources WHERE source_id='LXX'").fetchone()
    if not row or row[:-1] != lxx_source or json.loads(row[-1]) != {'introductions': {'LXX-LAM': lxx_introduction(repo)}}:
        raise ValueError('LXX source provenance differs')
    for table in ('verse_runs', 'verse_footnotes'):
        if db.execute(f"SELECT count(*) FROM {table} WHERE source_id='LXX'").fetchone() != (0,):
            raise ValueError(f'Unexpected LXX {table}')
    expected_search = [('verse',b,c,v,t,''.join(ch for ch in unicodedata.normalize('NFD',t.lower()) if unicodedata.category(ch)!='Mn').replace('ł','l').replace('ς','σ')) for b,c,v,t in verses]
    if db.execute("SELECT kind,target,chapter,verse,text,normalized FROM search_documents WHERE source='LXX' ORDER BY target,chapter,verse").fetchall() != expected_search:
        raise ValueError('LXX search documents differ from source')
    counts['LXX'] = len(verses)
    # FTS integrity-check requires a writable connection. Copy exactly the tested
    # database into RAM, check every indexed external-content row, then discard it.
    temp = sqlite3.connect(':memory:')
    db.backup(temp)
    try:
        temp.execute("INSERT INTO corpus_fts(corpus_fts, rank) VALUES('integrity-check',1)")
    finally:
        temp.close()
        db.close()
    with db_path.open('rb') as stream:
        snapshot_hash = hashlib.file_digest(stream, 'sha256').hexdigest()
    elapsed = time.monotonic() - started
    if elapsed > 60:
        raise TimeoutError(f'Data verification exceeded 60 seconds ({elapsed:.2f}s)')
    print(json.dumps({'seconds':round(elapsed,2),'sqliteVersion':sqlite3.sqlite_version,
                      'platform':platform.system()+' '+platform.machine(),'referenceSha256':actual_digest,
                      'counts':counts,'snapshotSha256':snapshot_hash}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', nargs='?', type=Path, default=Path('build/content.sqlite3'))
    parser.add_argument('--reference',type=Path, default=Path(__file__).with_name('golden-content-v1.zip'))
    parser.add_argument('--tags-dir', type=Path, default=Path(__file__).resolve().parents[2] / 'tags')
    parser.add_argument('--worker',action='store_true',help=argparse.SUPPRESS)
    opts = parser.parse_args()
    if opts.worker:
        digest = opts.reference.with_suffix('.sha256').read_text().split()[0]
        check(opts.database, opts.reference, digest, opts.tags_dir)
    else:
        try:
            sys.exit(subprocess.run([sys.executable,__file__,*sys.argv[1:],'--worker'],timeout=60).returncode)
        except subprocess.TimeoutExpired:
            sys.exit('Full data verification exceeded the 60 second watchdog')
