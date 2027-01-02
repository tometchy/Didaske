"""Import the pinned public-domain Brenton Greek Septuagint XeTeX edition."""
import hashlib
import json
import re

MARKER = re.compile(r"\\(?:(ChapOne|PsalmChap|Chap)\{(\d+)\}|(OneChap)\b|(VS|VerseOne)\{(\d+[a-z]?)\})")
HEADING = re.compile(r"\{\s*\\(?:SH|IS|IP)\s+[^{}]*\}")
PARAGRAPH = re.compile(r"\\par\s*\}|\{\s*\\(?:PP|D|MM)\s*")


def manifest(repo):
    return json.loads((repo / 'input-raw/lxx/manifest.json').read_text(encoding='utf-8'))


def introduction(repo):
    """The unnumbered Lamentations preface belongs before verse 1, not to it."""
    raw = (repo / 'input-raw/lxx/LAM_src.tex').read_text(encoding='utf-8-sig')
    matches = re.findall(r"\{\\IP\s+(.*?)\\par\s*\}", raw, re.S)
    if len(matches) != 1 or re.search(r'[{}\\]', matches[0]):
        raise ValueError('Unexpected LXX Lamentations introduction')
    return ' '.join(matches[0].split())


def parse_book(raw):
    """Yield numbered source records without modifying their Greek spelling."""
    markers = list(MARKER.finditer(raw))
    chapter = None
    seen = set()
    for i, marker in enumerate(markers):
        if marker[1] or marker[3]:
            chapter = int(marker[2]) if marker[1] else 1
            continue
        label = marker[5]
        if not chapter or (chapter, label) in seen:
            raise ValueError(f'Invalid or repeated LXX reference: {chapter}:{label}')
        seen.add((chapter, label))
        end = markers[i + 1].start() if i + 1 < len(markers) else len(raw)
        text = HEADING.sub('', raw[marker.end():end])
        text = PARAGRAPH.sub('', text).strip().rstrip('}').strip()
        text = ' '.join(text.split())
        if not text or re.search(r'[{}\\]', text):
            raise ValueError(f'Unknown markup or empty text at {chapter}:{label}: {text[:80]}')
        yield chapter, label, text


def grouped_verses(records):
    """Keep distinct source subverse labels within the numeric database anchor."""
    grouped = {}
    for chapter, label, text in records:
        verse = int(re.match(r'\d+', label)[0])
        if not verse:
            raise ValueError('Invalid LXX zero verse')
        key = chapter, verse
        if key in grouped and label.isdigit():
            raise ValueError(f'Duplicate numeric LXX verse: {key}')
        if label[-1].isalpha():
            text = f'[{label}] {text}'
        grouped.setdefault(key, []).append(text)
    return [(chapter, verse, ' '.join(parts)) for (chapter, verse), parts in grouped.items()]


def read_edition(repo):
    root = repo / 'input-raw/lxx'
    edition = manifest(repo)
    if edition['source'] != 'LXX' or len(edition['books']) != 52:
        raise ValueError('Unexpected LXX edition inventory')
    seen = set()
    total_records = total_verses = 0
    for book in edition['books']:
        book_id = book['id']
        if not book_id.startswith('LXX-') or book_id in seen:
            raise ValueError(f'Invalid LXX book namespace: {book_id}')
        seen.add(book_id)
        data = (root / book['file']).read_bytes()
        digest = hashlib.sha1(f'blob {len(data)}\0'.encode() + data, usedforsecurity=False).hexdigest()
        if digest != book['gitBlob']:
            raise ValueError(f'LXX raw source checksum mismatch: {book_id}')
        records = list(parse_book(data.decode('utf-8-sig')))
        verses = grouped_verses(records)
        if (len(records), len(verses), max(c for c, _, _ in verses)) != (
                book['records'], book['verses'], book['chapters']):
            raise ValueError(f'LXX reference inventory mismatch: {book_id}')
        total_records += len(records)
        total_verses += len(verses)
        for chapter, verse, text in verses:
            yield book_id, chapter, verse, text
    if (total_records, total_verses) != (28597, 28281):
        raise ValueError('Incomplete LXX source inventory')


def import_lxx(db, repo, position):
    for book in manifest(repo)['books']:
        position += 1
        db.execute('INSERT INTO books VALUES (?,?,?,?,?)',
                   (book['id'], book['abbr'], book['name_en'], book['name_pl'], position))
        db.execute('INSERT INTO source_books VALUES (?,?)', ('LXX', book['id']))
    db.executemany('INSERT INTO verses VALUES (?,?,?,?,?)',
                   (('LXX', *row) for row in read_edition(repo)))
