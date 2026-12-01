"""Independent projection of the versioned public Markdown tags for data verification."""
import re

from contract import TABLES

TAG_TABLES = ('tags', 'tag_ranges', 'tag_verses', 'tag_fathers')


def tag_records(directory, osis):
    for path in sorted(directory.glob('*.md')):
        if directory.is_symlink() or path.is_symlink() or not path.is_file():
            raise ValueError(f'Expected a regular public tag file: {path}')
        raw = path.read_bytes().decode('utf-8')
        lines = raw.replace('\r\n', '\n').split('\n')
        if lines[:2] != ['---', 'fragments:']:
            raise ValueError(f'Missing fragment list in {path}')
        end = lines.index('---', 2)
        body = '\n'.join(lines[end + 1:]).lstrip('\n')
        title, _, description = body.partition('\n')
        if not title.startswith('# ') or not title[2:].strip() or end == 2:
            raise ValueError(f'Missing title or fragments in {path}')
        yield 'tags', (path.stem, title[2:], description.strip(), raw)
        members = set()
        for ordinal, line in enumerate(lines[2:end], 1):
            if not line.startswith('  - '):
                raise ValueError(f'Malformed fragment list in {path}')
            expr = line[4:].strip()
            yield 'tag_ranges', (path.stem, ordinal, expr)
            location, interval = expr.rsplit(',', 1)
            first, _, last = interval.partition('-')
            name, chapter = re.fullmatch(r'(.*?)([0-9]{1,3})', location).groups()
            first_number, last_number = int(first), int(last or first)
            if not 1 <= first_number <= last_number <= 999:
                raise ValueError(f'Invalid tag interval in {path}: {expr}')
            father = name.startswith('Ignatius/')
            book = name.removeprefix('Ignatius/') if father else osis[name]
            for number in range(first_number, last_number + 1):
                members.add(('tag_fathers' if father else 'tag_verses',
                             (path.stem, book, int(chapter), number)))
        yield from members


def check_tag_rows(db, directory):
    # The book identifiers have their own independently frozen corpus comparison.
    osis = dict(db.execute('SELECT abbr,book_id FROM books'))
    expected = {name: [] for name in TAG_TABLES}
    for name, row in tag_records(directory, osis):
        expected[name].append(row)
    counts = {}
    for name, rows in expected.items():
        width, fields = TABLES[name]
        columns = fields.split()
        if set(r[1] for r in db.execute(f'PRAGMA table_info({name})')) != set(columns):
            raise ValueError(f'{name}: unexpected SQLite column set')
        sql = f'SELECT {",".join(columns)} FROM {name} ORDER BY {",".join(columns[:width])}'
        if sorted(rows) != db.execute(sql).fetchall():
            raise ValueError(f'{name} differs from the Markdown files in {directory}')
        counts[name] = len(rows)
    return counts
