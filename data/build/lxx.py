"""Import the pinned, unedited Swete Septuagint transcription from OpenLXX."""
import collections
import hashlib
import json
import re

LABEL = re.compile(r'[1-9]\d*[a-z]*(?:[-,][1-9]\d*[a-z]*)*\Z')
PIN = 'f24676c4e5b61405d80d43e0ddad883b3d5c4014'
BOOKS = 55
RECORDS = 29389


def manifest(repo):
    return json.loads((repo / 'input-raw/lxx/manifest.json').read_text(encoding='utf-8'))


def parse_book(raw):
    """Return the upstream chapter, exact reference label, and exact TSV text."""
    lines = raw.splitlines()
    if not lines or lines[0] != 'chapter\tverse\ttext':
        raise ValueError('Invalid Swete TSV header')
    seen = set()
    for line in lines[1:]:
        parts = line.split('\t')
        if len(parts) != 3:
            raise ValueError('Invalid Swete TSV record')
        chapter, label, text = parts
        if not re.fullmatch(r'[1-9]\d*', chapter) or not LABEL.fullmatch(label) or not text.strip():
            raise ValueError(f'Invalid Swete reference or empty text: {chapter}:{label}')
        key = int(chapter), label
        if key in seen:
            raise ValueError(f'Duplicate Swete source reference: {key}')
        seen.add(key)
        yield *key, text


def anchored_records(records):
    """Keep every row intact. Integer routes and visible source labels are distinct.

    Never merge, split, move or rewrite Greek verse text. Exact numeric labels
    reserve their natural anchors. Other labels get the first number if free,
    otherwise a private numeric anchor; the UI always displays the source label.
    Keep the supplied printed order within each common-numbered chapter.
    """
    chapters = collections.defaultdict(list)
    for chapter, label, text in records:
        chapters[chapter].append((label, text))
    anchors = {}
    for chapter, rows in chapters.items():
        used = {int(label) for label, _ in rows if label.isdigit()}
        extra = 1000 + max(used, default=0)
        for order, (label, text) in enumerate(rows, 1):
            if label.isdigit():
                anchor = int(label)
            else:
                anchor = int(re.match(r'\d+', label)[0])
                if anchor in used:
                    extra += 1
                    anchor = extra
                used.add(anchor)
            anchors[(chapter, label)] = (anchor, order)
    for chapter, label, text in records:
        anchor, order = anchors[(chapter, label)]
        yield chapter, anchor, label, order, text


def read_records(repo):
    root = repo / 'input-raw/lxx'
    edition = manifest(repo)
    if edition['source'] != 'LXX' or edition['commit'] != PIN or len(edition['books']) != BOOKS:
        raise ValueError('Unexpected Swete edition inventory')
    seen = set()
    total = 0
    for book in edition['books']:
        book_id = book['id']
        if not book_id.startswith('LXX-') or book_id in seen:
            raise ValueError(f'Invalid LXX book namespace: {book_id}')
        seen.add(book_id)
        data = (root / book['file']).read_bytes()
        digest = hashlib.sha1(f'blob {len(data)}\0'.encode() + data, usedforsecurity=False).hexdigest()
        if digest != book['gitBlob']:
            raise ValueError(f'LXX raw source checksum mismatch: {book_id}')
        records = list(parse_book(data.decode('utf-8')))
        if (len(records), len(records), max(c for c, _, _ in records)) != (
                book['records'], book['verses'], book['chapters']):
            raise ValueError(f'LXX reference inventory mismatch: {book_id}')
        total += len(records)
        for chapter, anchor, label, order, text in anchored_records(records):
            yield book_id, chapter, anchor, label, order, text
    if total != RECORDS:
        raise ValueError('Incomplete LXX source inventory')


def read_edition(repo):
    for book, chapter, anchor, _, _, text in read_records(repo):
        yield book, chapter, anchor, text


def reference_metadata(repo):
    """Sparse metadata for chapters with lettered, combined or transposed refs."""
    chapters = collections.defaultdict(list)
    for book, chapter, anchor, label, order, _ in read_records(repo):
        chapters[(book, chapter)].append((anchor, label, order))
    refs = {}
    for (book, chapter), rows in chapters.items():
        anchors = [anchor for anchor, _, _ in rows]
        if anchors != sorted(anchors) or any(str(anchor) != label for anchor, label, _ in rows):
            refs.setdefault(book, {})[str(chapter)] = {str(a): [label, order] for a, label, order in rows}
    return {'refs': refs}


def import_lxx(db, repo, position):
    for book in manifest(repo)['books']:
        position += 1
        db.execute('INSERT INTO books VALUES (?,?,?,?,?)',
                   (book['id'], book['abbr'], book['name_en'], book['name_pl'], position))
        db.execute('INSERT INTO source_books VALUES (?,?)', ('LXX', book['id']))
    db.executemany('INSERT INTO verses VALUES (?,?,?,?,?)',
                   (('LXX', *row) for row in read_edition(repo)))
