#!/usr/bin/env python3
"""Build the read-only Didaske SQLite snapshot entirely from local source files."""
import argparse
import gzip
import hashlib
import json
import os
import re
import sqlite3
import tempfile
import unicodedata
from pathlib import Path

from tnp import import_tnp
from word_families import load_families
from family35 import EDITIONS, import_family35
from lxx import import_lxx, introduction as lxx_introduction

HERE = Path(__file__).resolve().parent
SOURCES = {
    'TNP': ('pl', 'Toruński Przekład Nowego Przymierza', 'bible', 'input-raw/Biblia_przeklad_Torunski.epub', 'Świadome Chrześcijaństwo, seventh corrected electronic edition (2022).'),
    'UBG': ('pl', 'Uwspółcześniona Biblia Gdańska', 'bible', 'input-raw/UBG_2025.epub', 'Fundacja Wrota Nadziei (2017); electronic edition Logos Media (2017–2024).'),
    'KJV': ('en', 'King James Version', 'bible', 'input-raw/verses-1769.json', 'King James Version, 1769 text. Territorial redistribution review pending.'),
    'TR': ('grc', 'Textus Receptus', 'bible', 'input-raw/gnt.flat.json', 'Bundled GNT Ross text, morphology and definitions. Redistribution review pending.'),
    'F35-GRC': ('grc', 'Family 35 — Greek New Testament', 'bible', 'input-raw/f35/grcf35_usfx.zip', 'Copyright © 2020 Wilbur N. Pickering; Dwayne Green and Robert A. Boyd; eBible.org/grcf35; CC BY-NC-ND 4.0.'),
    'F35-ENG': ('en', 'Family 35 — New Testament with Commentary', 'bible', 'input-raw/f35/engf35_usfx.zip', 'Copyright © 2016 Wilbur N. Pickering, second edition; eBible.org/engf35; CC BY-SA 4.0.'),
    'LXX': ('grc', 'Septuagint — Brenton', 'bible', 'input-raw/lxx/manifest.json', 'Brenton Greek Septuagint, eBible.org/grcbrent, public domain; native verse numbering.'),
    'Ignatius': ('grc', 'Letters of Ignatius', 'fathers', 'input-raw/ignatius-seven-letters.xml', 'Kirsopp Lake (1912), Perseus / First1KGreek. See input-raw/ignatius-seven-letters.LICENSE.md.'),
    'Interlinear': ('grc', 'Greek Interlinear Translations', 'lexicon', 'input/GreekPolish/interlinear.jsonl.gz', 'Maciej Rapacz, CC BY-NC-SA 4.0. See input/GreekPolish/README.md.'),
    'Supplement': ('grc', 'Greek dictionary supplements', 'lexicon', 'input/GreekPolish/supplement.jsonl.gz', 'Multi-source; see individual entries and input/GreekPolish/README.md.'),
}
WORKS = [('Ef', 'To the Ephesians'), ('Mag', 'To the Magnesians'), ('Tral', 'To the Trallians'),
         ('Rz', 'To the Romans'), ('Filad', 'To the Philadelphians'), ('Smyr', 'To the Smyrnaeans'),
         ('Pol', 'To Polycarp')]


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True)


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def form_key(word):
    accents = unicodedata.normalize('NFD', word.lower()).replace('\u0300', '\u0301')
    return unicodedata.normalize('NFC', accents).replace('ς', 'σ')


def strong_form_key(surface):
    # The legacy morphology service uses the first lexical Greek word.
    # Preserve the unmodified source surface, including punctuation, separately.
    letters = []
    for character in surface:
        category = unicodedata.category(character)[0]
        greek = 0x370 <= ord(character) <= 0x3ff or 0x1f00 <= ord(character) <= 0x1fff
        if greek and category == 'L' or letters and category == 'M':
            letters.append(character)
        elif letters:
            break
    return form_key(''.join(letters))


def lines(root, subpath, abbr):
    for file in sorted((root / subpath / abbr).glob('*.yml'), key=lambda p: int(p.stem)):
        chapter = int(file.stem)
        for line in file.read_text(encoding='utf-8').splitlines():
            pair = json.loads('{' + line + '}')
            (reference, text), = pair.items()
            prefix = f'{abbr}{chapter},'
            if not reference.startswith(prefix) or not isinstance(text, str) or not text:
                raise ValueError(f'{file}: invalid verse {reference!r}')
            yield chapter, int(reference[len(prefix):]), text


def load_sources(db, repo, books):
    for source, (language, name, kind, locator, credit) in SOURCES.items():
        file = repo / locator
        metadata = {}
        if source in EDITIONS:
            vpl = repo / 'input-raw/f35' / (EDITIONS[source] + '_vpl.zip')
            metadata = {'referenceArchive': str(vpl.relative_to(repo)), 'referenceSha256': digest(vpl)}
        if source == 'LXX':
            metadata = {'introductions': {'LXX-LAM': lxx_introduction(repo)}}
        if file.suffix == '.gz':
            with gzip.open(file, 'rt', encoding='utf-8') as stream:
                metadata = json.loads(next(stream))
        db.execute('INSERT INTO sources VALUES (?,?,?,?,?,?,?,?)',
                   (source, language, name, kind, locator, digest(file), credit, compact(metadata)))
    for order, book in enumerate(books, 1):
        db.execute('INSERT INTO books VALUES (?,?,?,?,?)', (book['id'], book['abbr'], book['name_en'], book['name_pl'], order))
    for source in ('TNP', 'UBG', 'KJV', 'TR'):
        for book in books:
            if not (repo / 'input' / source / book['abbr']).is_dir():
                continue
            prefix = (source, book['id'])
            db.execute('INSERT INTO source_books VALUES (?,?)', prefix)
            db.executemany('INSERT INTO verses VALUES (?,?,?,?,?)',
                           (prefix + row for row in lines(repo / 'input', source, book['abbr'])))
    for order, (work, title) in enumerate(WORKS, 1):
        db.execute('INSERT INTO fathers_works VALUES (?,?,?)', (work, title, order))
        db.executemany('INSERT INTO fathers_passages VALUES (?,?,?,?)',
                       ((work, *row) for row in lines(repo / 'input', 'Fathers/Ignatius', work)))


def load_greek(db, repo, abbr):
    senses = {}

    def add_sense(form, source, sense):
        raw = compact(sense)
        senses.setdefault((form, source, raw), (form_key(form), form, source, sense.get('polish'),
                          sense.get('english'), sense.get('grammar'), sense.get('code'),
                          sense.get('pronunciation'), sense.get('lemma'), raw))

    columns = ('greek', 'polish', 'english', 'grammar', 'codes', 'pronunciation')
    with gzip.open(repo / SOURCES['Interlinear'][3], 'rt', encoding='utf-8') as stream:
        meta = json.loads(next(stream))
        if meta['schema'] != 2:
            raise ValueError('Unknown interlinear schema')
        for line in stream:
            record = json.loads(line)
            if 'form' in record:
                for sense in record['glosses']:
                    add_sense(record['form'], 'alias', sense)
                continue
            m = re.fullmatch(r'(.+?)(\d+),(\d+)', record['reference'])
            ref = (abbr[m[1]], int(m[2]), int(m[3]))
            for pos, token in enumerate(zip(*(record[col] for col in columns), strict=True), 1):
                greek, polish, english, grammar, code, pronunciation = token
                db.execute('INSERT INTO interlinear_tokens VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                           (*ref, pos, *token, form_key(greek)))
                add_sense(greek, 'interlinear', dict(polish=polish, english=english, grammar=grammar,
                                                    code=code, pronunciation=pronunciation))
    count = db.execute('SELECT COUNT(*) FROM interlinear_tokens').fetchone()[0]
    if count != meta['words']:
        raise ValueError('Interlinear count mismatch')
    with gzip.open(repo / SOURCES['Supplement'][3], 'rt', encoding='utf-8') as stream:
        meta = json.loads(next(stream))
        if meta['schema'] != 1:
            raise ValueError('Unknown dictionary supplement schema')
        for line in stream:
            record = json.loads(line)
            for sense in record['glosses']:
                add_sense(record['form'], 'supplement', sense)
    db.executemany('INSERT INTO form_senses VALUES (?,?,?,?,?,?,?,?,?,?)', senses.values())
    for row in json.loads((repo / SOURCES['TR'][3]).read_text(encoding='utf-8')):
        ref = (row['book_name_osis'], row['chapter'], row['verse'])
        for pos, word in enumerate(row['words'], 1):
            greek = word['greek']
            db.execute('INSERT INTO strong_tokens VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                       (*ref, pos, greek, strong_form_key(greek), word.get('strong'), word.get('grammar'),
                        word.get('definition'), word.get('dictionary_form'), word.get('transliteration'),
                        word.get('grammar_human'), compact(word)))


def tag_filename_key(path):
    slug = path.stem
    if (not slug or len(slug) > 80 or len(path.name.encode('utf-8')) > 255
            or not slug[0].isalnum() or slug != slug.strip() or unicodedata.normalize('NFC', slug) != slug
            or re.fullmatch(r'CON|PRN|AUX|NUL|(?:COM|LPT)[1-9¹²³]', slug, re.I)
            or any(c not in ' _-' and unicodedata.category(c)[0] not in 'LMN' for c in slug)):
        raise ValueError(f'Invalid tag file: {path}')
    return unicodedata.normalize('NFC', slug.lower())


def load_tags(db, repo, abbr):
    directory = repo / 'tags'
    if directory.is_symlink():
        raise ValueError('The tags directory must be a regular source directory')
    names = set()
    for path in sorted(directory.glob('*.md')):
        slug = path.stem
        key = tag_filename_key(path)
        if path.is_symlink() or not path.is_file() or key in names:
            raise ValueError(f'Invalid tag file: {path}')
        names.add(key)
        if path.stat().st_size > 512 * 1024:
            raise ValueError(f'Tag exceeds 512 KiB: {path}')
        raw = path.read_bytes().decode('utf-8')
        fm = re.fullmatch(r'---\nfragments:\n((?:  - [^\n]+\n)+)---\n+(?:# ([^\n]+))(?:\n(.*))?', raw.replace('\r\n', '\n'), re.S)
        if not fm or not fm[2].strip() or len(fm[1].splitlines()) > 4096:
            raise ValueError(f'Unrecognized tag format: {path}')
        db.execute('INSERT INTO tags VALUES (?,?,?,?)', (slug, fm[2], (fm[3] or '').strip(), raw))
        for i, line in enumerate(fm[1].splitlines(), 1):
            expr = line[4:].strip()
            m = re.fullmatch(r'(Ignatius/)?(.+?)([0-9]{1,3}),([0-9]{1,3})(?:-([0-9]{1,3}))?', expr)
            if not m:
                raise ValueError(f'Unsupported tag range at {path}: {expr}')
            chapter, first, last = int(m[3]), int(m[4]), int(m[5] or m[4])
            db.execute('INSERT INTO tag_ranges VALUES (?,?,?)', (slug, i, expr))
            if last < first:
                raise ValueError(f'Reversed range at {path}: {expr}')
            for number in range(first, last + 1):
                if m[1]:
                    db.execute('INSERT OR IGNORE INTO tag_fathers VALUES (?,?,?,?)', (slug, m[2], chapter, number))
                else:
                    key = (abbr[m[2]], chapter, number)
                    if not db.execute('SELECT 1 FROM verses WHERE book_id=? AND chapter=? AND verse=? LIMIT 1', key).fetchone():
                        raise ValueError(f'Missing tagged reference {key}')
                    db.execute('INSERT OR IGNORE INTO tag_verses VALUES (?,?,?,?)', (slug, *key))


def search_fold(text):
    decomposed = unicodedata.normalize('NFD', text.lower())
    return ''.join(c for c in decomposed if unicodedata.category(c) != 'Mn').replace('ł', 'l').replace('ς', 'σ')


# A deliberately accent-insensitive Latin search alias, not a pronunciation
# claim. Attested pronunciation and transliteration are indexed independently.
GREEK_LATIN = str.maketrans(dict(zip(
    'αβγδεζηθικλμνξοπρστυφχψω',
    ('a','b','g','d','e','z','e','th','i','k','l','m','n','x','o','p','r','s','t','y','ph','ch','ps','o'))))
GREEK_WORD = re.compile(r'[\u0370-\u03ff\u1f00-\u1fff\u0300-\u036f]+')


def greek_words(text):
    # Exclude Greek punctuation, while retaining combining marks and letters.
    for run in GREEK_WORD.findall(text):
        word = ''
        for ch in run:
            category = unicodedata.category(ch)[0]
            if category == 'L' or category == 'M' and word:
                word += ch
            elif word:
                yield word
                word = ''
        if word:
            yield word


def add_search_terms(terms, *values):
    # FTS tokenizes punctuation anyway. Store each normalized keyword only
    # once per document, not repeated descriptions from every annotated word.
    # The original source text and phrase positions remain in normalized.
    for value in values:
        if value is not None:
            terms.update(re.findall(r'[^\W_]+', search_fold(str(value)), re.UNICODE))


def add_grammar(terms, *values):
    for value in values:
        for code in (value or '').split('/'):
            code = code.strip()
            if re.fullmatch(r'[A-Za-z]+(?:-[A-Za-z0-9]+)+', code):
                add_search_terms(terms, 'morph' + code.replace('-', ''))
            else:
                add_search_terms(terms, code)


def add_strong(terms, number):
    if number and number > 0:
        add_search_terms(terms, number, f'G{number}')


def linguistic_search_terms(db):
    """Build aliases from the actual Greek surface and attested lexical data.

    Never attach TR metadata to a translated verse or transfer a Strong number
    between editions by verse position. Family 35 uses its own USFX identifiers.
    """
    senses, identities, contextual = {}, {}, {}
    for key, form, pronunciation, grammar, code in db.execute(
            'SELECT form_key,form,pronunciation,grammar,code FROM form_senses'):
        terms = senses.setdefault(key, set())
        add_search_terms(terms, pronunciation, search_fold(form).translate(GREEK_LATIN))
        add_grammar(terms, grammar, code)
    for book, chapter, verse, key, pronunciation, grammar, code in db.execute(
            'SELECT book_id,chapter,verse,form_key,pronunciation,grammar,code FROM interlinear_tokens'):
        terms = contextual.setdefault((book, chapter, verse, key), set())
        add_search_terms(terms, pronunciation)
        add_grammar(terms, grammar, code)
    entries = {key: set(terms) for key, terms in senses.items()}
    tr = {}
    for book, chapter, verse, key, number, grammar, human, transliteration in db.execute(
            'SELECT book_id,chapter,verse,form_key,strong,grammar,grammar_human,transliteration FROM strong_tokens'):
        terms = identities.setdefault((key, number), set())
        add_search_terms(terms, transliteration)
        add_grammar(terms, grammar, human)
        add_strong(terms, number)
        if key in entries:
            add_search_terms(entries[key], transliteration)
            add_grammar(entries[key], grammar, human)
            add_strong(entries[key], number)
            if number and number > 0:
                add_search_terms(entries[key], f'entrystrongg{number}')
        ref = (book, chapter, verse)
        selected = tr.setdefault(ref, set())
        add_search_terms(selected, search_fold(key).translate(GREEK_LATIN), transliteration)
        add_grammar(selected, grammar, human)
        add_strong(selected, number)
        selected.update(contextual.get((*ref, key), ()))

    # Preserve the edition's own token/identifier correspondence. If editorial
    # runs split a word, index surface aliases but do not guess its identifier.
    runs = {}
    for book, chapter, verse, text, locator in db.execute(
            "SELECT book_id,chapter,verse,text,locator FROM verse_runs WHERE source_id='F35-GRC' AND kind='text' ORDER BY book_id,chapter,verse,ordinal"):
        words = list(greek_words(text))
        match = re.fullmatch(r'usfx:strong:G([0-9]+)', locator, re.I)
        number = int(match[1]) if match and len(words) == 1 else None
        runs.setdefault((book, chapter, verse), []).extend((word, number) for word in words)

    # A pronunciation can be used for any exact attested surface, independently
    # of Strong identity. Grammar and transliteration candidates require the
    # edition's own Strong number AND the exact surface.
    pronunciations = {}
    for key, pronunciation in db.execute('SELECT DISTINCT form_key,pronunciation FROM form_senses'):
        add_search_terms(pronunciations.setdefault(key, set()), pronunciation)

    verses = {}
    for source, book, chapter, verse, text in db.execute(
            "SELECT v.source_id,book_id,chapter,verse,text FROM verses v JOIN sources s ON v.source_id=s.source_id WHERE s.language='grc'"):
        ref = (book, chapter, verse)
        selected = set(tr.get(ref, ())) if source == 'TR' else set()
        words = list(greek_words(text))
        tagged = runs.get(ref, []) if source == 'F35-GRC' else []
        if [word for word, _ in tagged] != words:
            tagged = [(word, None) for word in words]
        for word, number in tagged:
            key = form_key(word)
            add_search_terms(selected, search_fold(word).translate(GREEK_LATIN))
            selected.update(pronunciations.get(key, ()))
            add_strong(selected, number)
            if number:
                selected.update(identities.get((key, number), ()))
        if selected:
            verses[(source, *ref)] = selected
    return entries, verses


def concordance_search_terms(db):
    """Only explicit edition-specific identifiers are concordance evidence.

    Keep the Strong-only namespace separate from dictionary and linguistic
    aliases. Include all tagged editions, not just Greek or the TR reference.
    """
    refs = {}

    def add(ref, code):
        match = re.fullmatch(r'([GH])0*([1-9][0-9]*)', code, re.I)
        if match:
            canonical = (match[1] + match[2]).lower()
            refs.setdefault(ref, set()).update((canonical, 'strong' + canonical))

    for book, chapter, verse, number in db.execute(
            'SELECT DISTINCT book_id,chapter,verse,strong FROM strong_tokens WHERE strong>0'):
        add(('TR', book, chapter, verse), f'G{number}')
    for source, book, chapter, verse, locator in db.execute(
            "SELECT DISTINCT source_id,book_id,chapter,verse,locator FROM verse_runs "
            "WHERE kind='text' AND locator LIKE 'usfx:strong:%'"):
        for code in re.split(r'[\s,;]+', locator.split(':', 2)[2].strip()):
            add((source, book, chapter, verse), code)
    return refs


def load_search(db):
    docs = list(db.execute("SELECT 'verse',source_id,book_id,chapter,verse,text FROM verses"))
    docs.extend(db.execute("SELECT 'fathers','Ignatius',work_id,chapter,ordinal,text FROM fathers_passages"))
    entries = {}
    for key, form, pl, en, lemma in db.execute('SELECT form_key,form,polish,english,lemma FROM form_senses ORDER BY rowid'):
        phrases = entries.setdefault(key, {})
        for value in (form, pl, en, lemma):
            if value and value.strip() and value != '-':
                phrases.setdefault(value, None)
    for key, phrases in entries.items():
        docs.append(('entry', 'Dictionary', key, 0, 0, ' · '.join(phrases)))
    entry_terms, verse_terms = linguistic_search_terms(db)
    concordance_terms = concordance_search_terms(db)
    # Keep frozen original document IDs stable when appending new editions.
    legacy = sorted(doc for doc in docs if doc[1] not in EDITIONS and doc[1] != 'LXX')
    added = sorted(doc for doc in docs if doc[1] in EDITIONS)
    for index, doc in enumerate(legacy + added + sorted(doc for doc in docs if doc[1] == 'LXX'), 1):
        decomposed = unicodedata.normalize('NFD', doc[-1].lower())
        normalized = ''.join(c for c in decomposed if unicodedata.category(c) != 'Mn')
        db.execute('INSERT INTO search_documents VALUES (?,?,?,?,?,?,?,?)',
                   (index, *doc, normalized.replace('ł', 'l').replace('ς', 'σ')))
        kind, source, target, chapter, verse, _ = doc
        aliases = entry_terms.get(target) if kind == 'entry' else verse_terms.get((source, target, chapter, verse)) if kind == 'verse' else None
        if kind == 'verse':
            aliases = set(aliases or ()) | concordance_terms.get((source, target, chapter, verse), set())
        if aliases:
            db.execute('INSERT INTO search_annotations VALUES (?,?)', (index, ' '.join(sorted(aliases))))
    db.execute("INSERT INTO corpus_fts(corpus_fts) VALUES('rebuild')")
    db.execute("INSERT INTO corpus_fts(corpus_fts) VALUES('optimize')")
    db.execute("INSERT INTO corpus_fts(corpus_fts,rank) VALUES('integrity-check',1)")


def build(repo, db_path):
    books = json.loads((HERE / 'books.json').read_text(encoding='utf-8'))
    abbr = {b['abbr']: b['id'] for b in books}
    db = sqlite3.connect(db_path)
    try:
        db.executescript((HERE / 'schema.sql').read_text(encoding='utf-8'))
        load_sources(db, repo, books)
        import_tnp(db, repo / SOURCES['TNP'][3], books)
        import_family35(db, repo)
        import_lxx(db, repo, len(books))
        load_greek(db, repo, abbr)
        load_families(db, repo)
        abbr.update(db.execute("SELECT abbr,book_id FROM books WHERE book_id LIKE 'LXX-%'"))
        load_tags(db, repo, abbr)
        load_search(db)
        db.executemany('INSERT INTO meta VALUES (?,?)', [('schemaVersion','1'), ('normalizationVersion','1')])
        if db.execute('PRAGMA foreign_key_check').fetchone() or db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise RuntimeError('Snapshot integrity check failed')
        counts = dict(db.execute('SELECT source_id, COUNT(*) FROM verses GROUP BY source_id'))
        db.commit()
        # Pack the immutable release snapshot; no free pages or fragmented
        # insertion-order B-trees need to be distributed to every device.
        db.execute('VACUUM')
    finally:
        db.close()
    return {'schemaVersion': 1, 'sha256': digest(db_path), 'bytes': db_path.stat().st_size,
            'verses': counts, 'publicationStatus': 'local-review'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path('.'))
    parser.add_argument('--output', type=Path, default=Path('build/content.sqlite3'))
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp_dir:
        temp = Path(tmp_dir)
        manifest = build(args.repo, temp / 'content.sqlite3')
        (temp / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
        os.replace(temp / 'content.sqlite3', args.output)
        os.replace(temp / 'manifest.json', args.output.with_name('manifest.json'))
    print(json.dumps(manifest))


if __name__ == '__main__':
    main()
