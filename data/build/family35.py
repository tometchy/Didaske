"""Import the local eBible Family 35 USFX archives without rewriting scripture."""
import json
import re
from copy import copy
from xml.etree import ElementTree as ET
from zipfile import ZipFile

EDITIONS = {'F35-GRC': 'grcf35', 'F35-ENG': 'engf35'}
BOOKS = dict(zip(
    'MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(),
    'Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(),
    strict=True))
COUNTS = {'F35-GRC': 7954, 'F35-ENG': 7953}
STYLES = {'it': ('italic',), 'bd': ('bold',), 'bdit': ('bold', 'italic'),
          'sup': ('superscript',), 'sc': ('small_caps',)}


def xml_member(repo, edition, kind):
    stem = EDITIONS[edition] + '_' + kind
    with ZipFile(repo / 'input-raw/f35' / (stem + '.zip')) as archive:
        return ET.fromstring(archive.read(stem + '.xml'))


def normalized(text):
    # Only XML layout whitespace is collapsed. No Unicode, punctuation or case
    # normalization is performed on the display text.
    return re.sub(r'\s+', ' ', text).strip()


def parse_usfx(root):
    """Yield (OSIS book, chapter, verse, text, runs, notes)."""
    seen_books = set()
    for book in root.findall('book'):
        usfm = book.attrib['id']
        if usfm not in BOOKS:
            if book.findall('.//v'):
                raise ValueError(f'Unexpected verse-bearing book: {usfm}')
            continue
        if usfm in seen_books:
            raise ValueError(f'Duplicate book {usfm}')
        seen_books.add(usfm)
        chapter = None
        verse = None
        events = []
        last_ref = (0, 0)
        rows = []

        def finish():
            nonlocal verse, events
            parts, notes, runs = [], [], []
            offset = 0
            for kind, value, styles, locator in events:
                if kind == 'note':
                    ordinal = len(notes) + 1
                    body = normalized(''.join(value.itertext()))
                    if not body:
                        raise ValueError(f'Empty note: {usfm} {chapter}:{verse}')
                    node = copy(value)
                    node.tail = None
                    raw = ET.tostring(node, encoding='unicode')
                    label = str(ordinal)
                    notes.append((ordinal, label, body, raw, offset, offset))
                    runs.append((len(runs)+1, 'footnoteRef', label, '[]', ordinal, label, f'usfx:{ordinal}'))
                    continue
                text = re.sub(r'\s+', ' ', value)
                if offset == 0 or (parts and parts[-1].endswith(' ')):
                    text = text.lstrip(' ')
                if not text:
                    continue
                parts.append(text)
                offset += len(text)
                runs.append((len(runs)+1, 'text', text, json.dumps(styles, separators=(',', ':')), None, value, locator))
            display = ''.join(parts).rstrip(' ')
            if not display:
                raise ValueError(f'Empty verse: {usfm} {chapter}:{verse}')
            # Remove only trailing layout whitespace from the final text run.
            for index in range(len(runs)-1, -1, -1):
                run = runs[index]
                if run[1] == 'text':
                    runs[index] = (*run[:2], run[2].rstrip(' '), *run[3:])
                    if runs[index][2]:
                        break
            notes = [(n, label, body, raw, min(start, len(display)), min(end, len(display)))
                     for n, label, body, raw, start, end in notes]
            rows.append((BOOKS[usfm], chapter, verse, display, runs, notes))
            verse, events = None, []

        def append(text, styles, locator):
            if verse is not None and text:
                events.append(('text', text, styles, locator))

        def walk(node, styles=(), locator='usfx'):
            nonlocal chapter, verse, last_ref
            tag = node.tag
            if tag == 'c':
                if verse is not None:
                    raise ValueError(f'Unclosed verse before chapter: {usfm}')
                chapter = int(node.attrib['id'])
                return
            if tag == 'v':
                if verse is not None:
                    raise ValueError(f'Unclosed verse: {usfm} {chapter}:{verse}')
                verse = int(node.attrib['id'])
                if not chapter or (chapter, verse) <= last_ref or node.attrib['bcv'] != f'{usfm}.{chapter}.{verse}':
                    raise ValueError(f'Invalid reference {node.attrib}')
                last_ref = chapter, verse
                return
            if tag == 've':
                if verse is None:
                    raise ValueError(f'Unmatched verse end: {usfm}')
                finish()
                return
            if tag == 'f':
                if verse is not None:
                    events.append(('note', node, (), 'usfx'))
                return
            if tag in ('fig', 'vp'):
                return
            if tag == 'optionalLineBreak':
                return
            styles = tuple(dict.fromkeys((*styles, *STYLES.get(tag, ()))))
            if tag == 'w' and node.get('s'):
                # Preserve the edition's own Strong identifier, not TR positions.
                locator = 'usfx:strong:' + node.attrib['s']
            append(node.text, styles, locator)
            for child in node:
                walk(child, styles, locator)
                append(child.tail, styles, locator)

        walk(book)
        if verse is not None:
            raise ValueError(f'Unclosed last verse: {usfm}')
        yield from rows
    if seen_books != set(BOOKS):
        raise ValueError(f'Missing canonical books: {set(BOOKS)-seen_books}')


def read_edition(repo, edition):
    rows = list(parse_usfx(xml_member(repo, edition, 'usfx')))
    vpl = xml_member(repo, edition, 'vpl')
    references = [(BOOKS[node.attrib['b']], int(node.attrib['c']), int(node.attrib['v']))
                  for node in vpl.findall('v')]
    actual = [row[:3] for row in rows]
    if len(actual) != COUNTS[edition] or len(set(references)) != len(references) or set(actual) != set(references):
        raise ValueError(f'{edition}: USFX/VPL reference coverage mismatch')
    return rows


def import_family35(db, repo):
    for edition in EDITIONS:
        rows = read_edition(repo, edition)
        db.executemany('INSERT INTO source_books VALUES (?,?)',
                       ((edition, book) for book in sorted({r[0] for r in rows})))
        for book, chapter, verse, text, runs, notes in rows:
            key = edition, book, chapter, verse
            db.execute('INSERT INTO verses VALUES (?,?,?,?,?)', (*key, text))
            db.executemany('INSERT INTO verse_footnotes VALUES (?,?,?,?,?,?,?,?,?,?)',
                           ((*key, *note) for note in notes))
            db.executemany('INSERT INTO verse_runs VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                           ((*key, *run) for run in runs))
