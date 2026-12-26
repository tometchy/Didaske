#!/usr/bin/env python3
"""Build a read-only literature catalog and search index from pinned local sources."""
import argparse
import hashlib
import json
import re
import sqlite3
import tempfile
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/'
PUBLIC_DOMAIN = 'https://creativecommons.org/publicdomain/mark/1.0/'
XML_LANG = '{http://www.w3.org/XML/1998/namespace}lang'


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def local(node):
    return node.tag.rsplit('}', 1)[-1]


def caption(node):
    return ' '.join(' '.join(node.itertext()).split())


def folded(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if unicodedata.category(c) != 'Mn').replace('ς', 'σ').replace('ł', 'l')


def segments(node):
    """Preserve note positions and mixed-content tails, keeping prose and notes separate."""
    parts, pending = [], []
    def flush():
        if pending:
            text = re.sub(r'[\t\n\r ]+', ' ', ''.join(pending))
            if text:
                parts.append({'text': text})
            pending.clear()

    def visit(element):
        tag = local(element)
        if tag == 'note':
            flush()
            note = {'note': ' '.join(''.join(element.itertext()).split()), 'label': element.get('n', '')}
            if element.get(XML_LANG):
                note['language'] = {'eng':'en','lat':'la'}.get(element.get(XML_LANG), element.get(XML_LANG))
            descendants = element.findall('.//{*}note')
            if descendants:
                note['nested'] = [{'label': n.get('n',''), 'note': ' '.join(''.join(n.itertext()).split())} for n in descendants]
            parts.append(note)
            return
        if tag in ('p', 'head', 'ab', 'l'):
            pending.append(' ')
        pending.append(element.text or '')
        for child in element:
            visit(child)
            pending.append(child.tail or '')
        if tag in ('p', 'head', 'ab', 'l'):
            pending.append(' ')
    visit(node)
    flush()
    if parts and 'text' in parts[0]:
        parts[0]['text'] = parts[0]['text'].lstrip()
    if parts and 'text' in parts[-1]:
        parts[-1]['text'] = parts[-1]['text'].rstrip()
    return [p for p in parts if p.get('text') or 'note' in p]


def tei_sections(edition):
    """Assign addressable references in source order. Keep unnumbered matter adjacent."""
    def walk(parent, book=''):
        pending = []
        last_division = ('front', '—')
        for child in parent:
            if local(child) != 'div':
                parts = segments(child)
                if parts:
                    pending.append(parts)
                continue
            subtype = child.get('subtype')
            if subtype == 'book':
                book_id = child.attrib['n']
                for result in walk(child, book_id):
                    if pending:
                        for parts in pending:
                            yield result[0], None, parts
                        pending.clear()
                    yield result
                    last_division = result[0]
                continue
            if subtype != 'section':
                raise ValueError(f'Unsupported text division {child.attrib}')
            number = child.attrib['n']
            start = ((int(number) - 1) // 25) * 25 + 1
            block = f'{start}-{start + 24}'
            division = (f'{book}-{block}', f'{book} · {block}') if book else (block, block)
            for parts in pending:
                yield division, None, parts
            pending.clear()
            ref = f'{book}.{number}' if book else number
            yield division, ref, segments(child)
            last_division = division
        for parts in pending:
            yield last_division, None, parts

    extras = 0
    for division, ref, parts in walk(edition):
        if ref is None:
            extras += 1
            ref = f'editorial-{extras}'
        yield division, ref, parts


def store_passages(db, key, rows):
    divisions = set()
    for pos, (division, ref, parts) in enumerate(rows, 1):
        division_id, label = division
        if division_id not in divisions:
            divisions.add(division_id)
            db.execute('INSERT INTO divisions VALUES(?,?,?,?,?,?)', (*key, division_id, label, len(divisions)))
        text = ' '.join(''.join(p.get('text','') for p in parts).split())
        row = db.execute('INSERT INTO passages VALUES(?,?,?,?,?,?,?,?)', (*key, division_id, ref, pos, text, compact(parts)))
        db.execute('INSERT INTO literature_fts(rowid,text) VALUES(?,?)', (row.lastrowid, folded(text)))
    if not divisions:
        raise ValueError(f'Empty edition {key}')


def store_edition(db, key, language, credit, license_url, source_url, name=None, legacy=False):
    db.execute('''INSERT INTO editions VALUES(?,?,?,?,?,?,?,?,?,
               (SELECT coalesce(max(position),0)+1 FROM editions WHERE author_id=? AND work_id=?))''',
               (*key, language, credit, license_url, source_url, name, legacy, *key[:2]))


def verified_sources(archive, lock):
    if sorted(archive.namelist()) != sorted(lock['blobs']):
        raise ValueError('Source archive inventory mismatch')
    for path, digest in lock['blobs'].items():
        raw = archive.read(path)
        if hashlib.sha1(f'blob {len(raw)}\0'.encode() + raw).hexdigest() != digest:
            raise ValueError(f'Source digest mismatch: {path}')


def import_tei(db, author_id, work, archive, lock, group):
    prefix = f'{group}/{work}/'
    cts = ET.fromstring(archive.read(prefix + '__cts__.xml'))
    found = set()
    for version in cts:
        if local(version) not in ('edition', 'translation'):
            continue
        urn = version.attrib['urn']
        filename = prefix + urn.split(':')[-1] + '.xml'
        edition_id = urn.split('.')[-1]
        source = ET.fromstring(archive.read(filename))
        header = source.find('{*}teiHeader')
        edition = source.find('{*}text/{*}body/{*}div')
        if edition.attrib['n'] != urn or version.get(XML_LANG) != edition.get(XML_LANG):
            raise ValueError(f'CTS identity mismatch: {filename}')
        license_rows = [node.get('target') for node in header.findall('.//{*}availability/{*}licence')]
        if license_rows != [LICENSE]:
            raise ValueError(f'Unreviewed license: {filename} {license_rows}')
        url = f'https://github.com/{lock["repository"]}/blob/{lock["revision"]}/{filename}'
        monograph = header.find('.//{*}sourceDesc/{*}listBibl/{*}biblStruct/{*}monogr')
        bibliography = caption(monograph)
        name = ', '.join(caption(editor) for editor in monograph.findall('{*}editor'))
        contributors = header.find('.//{*}titleStmt')
        credits = [caption(item) for item in contributors if local(item) in ('respStmt','sponsor','funder','principal')]
        credit = (bibliography + ' Open Greek and Latin, First1KGreek. ' + ' · '.join(credits)
                  + '. Didaske TEI conversion, CC BY-SA 4.0.')
        language = {'eng': 'en', 'grc': 'grc'}[version.attrib[XML_LANG]]
        key = (author_id, work, edition_id)
        store_edition(db, key, language, credit, LICENSE, url, name)
        store_passages(db, key, tei_sections(edition))
        found.add(filename)
    if found != {n for n in lock['blobs'] if n.startswith(prefix) and not n.endswith('__cts__.xml')}:
        raise ValueError(f'Unmapped source edition: {work}')


def import_yaml(db, author_id, work, source, legacy):
    key = (author_id, work, source['edition_id'])
    store_edition(db, key, source['language'], source['credit'], source['license_url'],
                  source['source_url'], source.get('name'), legacy)
    def rows():
        for path in sorted((ROOT / source['directory'] / work).glob('*.yml'), key=lambda p: int(p.stem)):
            for line in path.read_text().splitlines():
                (original, text), = json.loads('{' + line + '}').items()
                prefix = work + path.stem + ','
                ref = original.removeprefix(prefix)
                if ref == original or not ref.isdecimal() or not text:
                    raise ValueError(f'Invalid legacy reference {original}')
                yield (path.stem, path.stem), ref, [{'text':text}]
    store_passages(db, key, rows())


def import_epistles(db, author_id, works, source):
    raw = (ROOT / source['file']).read_bytes()
    if hashlib.sha256(raw).hexdigest() != source['sha256']:
        raise ValueError(f'Source digest mismatch: {source["file"]}')
    root = ET.fromstring(raw)
    licenses = [node.get('target') for node in root.findall('.//{*}availability/{*}licence')]
    edition = root.find('{*}text/{*}body/{*}div')
    license_url = source['license_url']
    if (license_url not in {LICENSE, PUBLIC_DOMAIN} or licenses != [license_url]
            or edition.get('n') != source['urn']
            or {'eng': 'en', 'pol': 'pl'}.get(edition.get(XML_LANG)) != source['language']):
        raise ValueError(f'Unreviewed source edition: {source["file"]}')

    epistles = {node.attrib['n']: node for node in edition.findall('{*}div[@subtype="epistle"]')}
    if set(epistles) != {work['tei_epistle'] for work in works}:
        raise ValueError(f'Epistle inventory mismatch: {source["file"]}')

    def rows(epistle):
        for chapter in epistle.findall('{*}div[@subtype="chapter"]'):
            number = chapter.attrib['n']
            division = '0' if number == 'pref' else number
            for section in chapter.findall('{*}div[@subtype="section"]'):
                ref = section.attrib['n']
                yield (division, division), '1' if ref == 'sal' else ref, segments(section)

    for work in works:
        key = (author_id, work['work_id'], source['edition_id'])
        store_edition(db, key, source['language'], source['credit'], license_url,
                      source['source_url'], source['name'])
        store_passages(db, key, rows(epistles[work['tei_epistle']]))


def import_source(db, author_id, works, source):
    if source['format'] == 'chapter-yaml':
        for work in works:
            import_yaml(db, author_id, work['work_id'], source,
                        bool(source.get('legacy') and work.get('legacy_work_id')))
        return
    if source['format'] == 'epistle-tei':
        import_epistles(db, author_id, works, source)
        return
    if source['format'] != 'cts-tei':
        raise ValueError(f'Unknown source format: {source["format"]}')
    lock = json.loads((ROOT / source['lock']).read_text())
    group = source['group']
    with zipfile.ZipFile(ROOT / source['archive']) as archive:
        verified_sources(archive, lock)
        discovered = {name.split('/')[-2] for name in archive.namelist()
                      if name.startswith(group + '/') and name.endswith('/__cts__.xml')
                      and name != group + '/__cts__.xml'}
        if discovered != {work['work_id'] for work in works}:
            raise ValueError(f'Catalog does not match the pinned work inventory for {group}')
        for work in works:
            import_tei(db, author_id, work['work_id'], archive, lock, group)


def build(output, catalog_path=HERE / 'literature-catalog.json'):
    output.parent.mkdir(parents=True, exist_ok=True)
    catalog = json.loads(catalog_path.read_text())
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        dbpath = Path(temp) / 'literature.sqlite3'
        db = sqlite3.connect(dbpath)
        try:
            db.executescript((HERE / 'literature.sql').read_text())
            for pos, author in enumerate(catalog, 1):
                author_id = author['author_id']
                db.execute('INSERT INTO authors VALUES(?,?,?,?,?,?,?)',
                           (author_id,author['name_pl'],author['name_en'],author['classification'],
                            author.get('description_pl'),author.get('description_en'),pos))
                works = author['works']
                for ordinal, work in enumerate(works, 1):
                    db.execute('INSERT INTO works VALUES(?,?,?,?,?,?)',
                               (author_id, work['work_id'], work['title_pl'], work['title_en'],
                                work.get('legacy_work_id'), ordinal))
                for source in author['sources']:
                    import_source(db, author_id, works, source)
            db.execute("INSERT INTO literature_fts(literature_fts) VALUES('optimize')")
            db.execute("INSERT INTO literature_fts(literature_fts) VALUES('integrity-check')")
            if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)] or db.execute('PRAGMA foreign_key_check').fetchall():
                raise ValueError('Literature integrity check failed')
            db.commit()
        finally:
            db.close()
        with dbpath.open('rb') as file:
            manifest = {'schemaVersion':1, 'bytes':dbpath.stat().st_size, 'sha256':hashlib.file_digest(file,'sha256').hexdigest()}
        manifest_path = Path(temp) / 'literature-manifest.json'
        manifest_path.write_text(json.dumps(manifest, indent=2)+'\n')
        dbpath.replace(output)
        manifest_path.replace(output.with_name('literature-manifest.json'))
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'build/literature.sqlite3')
    args = parser.parse_args()
    print(json.dumps(build(args.output)))
