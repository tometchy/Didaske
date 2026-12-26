import copy
import hashlib
import json
import runpy
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'data/build'))
import literature


class LiteratureImportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.folder = Path(temp.name)
        cls.output = cls.folder / 'literature.sqlite3'
        cls.manifest = literature.build(cls.output)
        cls.db = sqlite3.connect(cls.output)
        cls.addClassCleanup(cls.db.close)

    def test_all_pinned_tei_bodies_notes_and_references(self):
        lock = json.loads((ROOT / 'input-raw/philo/source-lock.json').read_text())
        numbered, note_count = 0, 0
        with zipfile.ZipFile(ROOT / 'input-raw/philo/first1k-tlg0018.zip') as archive:
            editions = [n for n in archive.namelist() if n.endswith('.xml') and not n.endswith('__cts__.xml')]
            self.assertEqual(len(editions), 62)
            for path in editions:
                with self.subTest(path=path):
                    raw = archive.read(path)
                    prefix = f'blob {len(raw)}\0'.encode()
                    self.assertEqual(hashlib.sha1(prefix + raw).hexdigest(), lock['blobs'][path])
                    root = ET.fromstring(raw)
                    body = root.find('{*}text/{*}body')
                    work, edition = path.split('/')[-1][:-4].split('.')[1:]
                    rows = self.db.execute("""SELECT ref,segments FROM passages
                        WHERE author_id='philo' AND work_id=? AND edition_id=? ORDER BY position""", (work,edition)).fetchall()
                    text = []
                    notes = []
                    for _, data in rows:
                        for part in json.loads(data):
                            text.append(part['note'] if 'note' in part else part['text'])
                            if 'note' in part:
                                notes.append((part['label'],part['note']))
                                notes.extend((n['label'], n['note']) for n in part.get('nested', []))
                    # The digital reader folds whitespace in the print transcription.
                    # Every letter, combining mark and punctuation character stays in order.
                    self.assertEqual(''.join(''.join(text).split()), ''.join(''.join(body.itertext()).split()))
                    expected_notes = [(n.get('n',''), ' '.join(''.join(n.itertext()).split())) for n in body.findall('.//{*}note')]
                    self.assertEqual(notes, expected_notes)
                    note_count += len(notes)
                    refs = []
                    for container in body.findall('{*}div'):
                        for item in container.findall('{*}div'):
                            if item.get('subtype') == 'book':
                                refs.extend(item.get('n') + '.' + n.get('n') for n in item.findall('{*}div'))
                            else:
                                refs.append(item.attrib['n'])
                    self.assertEqual([ref for ref, _ in rows if not ref.startswith('editorial-')], refs)
                    numbered += len(refs)
                    licence = root.find('.//{*}publicationStmt/{*}availability/{*}licence')
                    self.assertEqual(licence.get('target'), literature.LICENSE)
        self.assertEqual((numbered, note_count), (15744, 5713))

    def test_reference_alignment_and_missing_english_passages(self):
        def texts(work, ref):
            return dict(self.db.execute("SELECT edition_id,text FROM passages WHERE author_id='philo' AND work_id=? AND ref=?", (work,ref)))
        creation = texts('tlg001','24')
        self.assertIn('θεοῦ λόγον', creation['1st1K-grc1'])
        self.assertIn('reason of God', creation['1st1K-eng1'])
        for work, ref in [('tlg003','127'),('tlg013','63'),('tlg013','146'),('tlg013','147'),
                          ('tlg015','205'),('tlg015','206'),('tlg019','1.228'),('tlg019','1.229'),('tlg019','1.230')]:
            self.assertEqual(set(texts(work,ref)), {'1st1K-grc1','1st1K-eng1'})
        self.assertEqual(set(texts('tlg024','1.177')), {'1st1K-grc1'})
        self.assertTrue(self.db.execute("""
            SELECT 1 FROM literature_fts JOIN passages p ON p.rowid=literature_fts.rowid
            WHERE literature_fts MATCH '"θεου λογον"' AND p.work_id='tlg001' AND p.ref='24'
        """).fetchone())

    def test_ignatius_translation_matches_all_numbered_source_sections(self):
        source = ROOT / 'input-raw/ignatius/tlg1443.tlg001.perseus-eng1.xml'
        root = ET.parse(source)
        epistles = root.findall('.//{*}div[@subtype="epistle"]')
        works = ('Ef', 'Mag', 'Tral', 'Rz', 'Filad', 'Smyr', 'Pol')
        self.assertEqual(len(epistles), len(works))
        total, notes = 0, 0
        for work, epistle in zip(works, epistles):
            rows = self.db.execute("""SELECT division_id,ref,segments FROM passages
                WHERE author_id='ignatius' AND work_id=? AND edition_id='perseus-eng1' ORDER BY position""",
                (work,)).fetchall()
            chapters = epistle.findall('{*}div[@subtype="chapter"]')
            self.assertEqual({row[0] for row in rows}, {p.stem for p in (ROOT / 'input/Fathers/Ignatius' / work).glob('*.yml')})
            expected = [('0' if chapter.get('n') == 'pref' else chapter.get('n'),
                         '1' if section.get('n') == 'sal' else section.get('n'), section)
                        for chapter in chapters for section in chapter.findall('{*}div[@subtype="section"]')]
            self.assertEqual([(chapter, ref) for chapter, ref, _ in rows],
                             [(chapter, ref) for chapter, ref, _ in expected])
            for (_, _, serialized), (_, _, section) in zip(rows, expected):
                parts = json.loads(serialized)
                self.assertEqual(''.join(''.join(p.get('text', p.get('note', '')) for p in parts).split()),
                                 ''.join(''.join(section.itertext()).split()))
                self.assertEqual([p['note'] for p in parts if 'note' in p],
                                 [' '.join(''.join(n.itertext()).split()) for n in section.findall('.//{*}note')])
                notes += sum('note' in p for p in parts)
            total += len(rows)
        self.assertEqual((total, notes), (207, 149))

    def test_lisiecki_polish_source_is_reproducible_and_complete(self):
        source = ROOT / 'input-raw/ignatius/lisiecki-1924.xml'
        converter = runpy.run_path(str(ROOT / 'data/build/prepare-ignatius-lisiecki.py'))
        self.assertEqual(converter['convert'](), source.read_bytes())
        root = ET.parse(source)
        self.assertEqual(root.find('.//{*}availability/{*}licence').get('target'),
                         literature.PUBLIC_DOMAIN)
        counts = {'Ef': (22, 47), 'Mag': (16, 26), 'Tral': (14, 30), 'Rz': (11, 28),
                  'Filad': (12, 24), 'Smyr': (14, 27), 'Pol': (9, 21)}
        epistles = root.findall('.//{*}div[@subtype="epistle"]')
        self.assertEqual(len(epistles), len(counts))
        for (work, (chapter_count, section_count)), epistle in zip(counts.items(), epistles):
            with self.subTest(work=work):
                edition = self.db.execute("""SELECT language, license_url, legacy FROM editions
                    WHERE author_id='ignatius' AND work_id=? AND edition_id='lisiecki-1924-pl'""",
                    (work,)).fetchone()
                self.assertEqual(edition, ('pl', literature.PUBLIC_DOMAIN, 0))
                rows = self.db.execute("""SELECT division_id, ref, text FROM passages
                    WHERE author_id='ignatius' AND work_id=? AND edition_id='lisiecki-1924-pl'
                    ORDER BY position""", (work,)).fetchall()
                self.assertEqual(len(rows), section_count)
                self.assertEqual({row[0] for row in rows}, {str(i) for i in range(chapter_count)})
                self.assertEqual({row[0] for row in rows},
                    {p.stem for p in (ROOT / 'input/Fathers/Ignatius' / work).glob('*.yml')})
                expected = [('0' if chapter.get('n') == 'pref' else chapter.get('n'),
                             '1' if section.get('n') == 'sal' else section.get('n'),
                             ' '.join(''.join(section.itertext()).split()))
                            for chapter in epistle.findall('{*}div[@subtype="chapter"]')
                            for section in chapter.findall('{*}div[@subtype="section"]')]
                self.assertEqual(rows, expected)
                self.assertTrue(all(text for _, _, text in rows))
                self.assertNotIn('¬', ''.join(row[2] for row in rows))
                self.assertNotIn('^', ''.join(row[2] for row in rows))
        def passage(work, chapter, section):
            return self.db.execute("""SELECT text FROM passages WHERE author_id='ignatius'
               AND edition_id='lisiecki-1924-pl' AND work_id=? AND division_id=? AND ref=?""",
               (work, chapter, section)).fetchone()[0]
        # Independent print anchors, including the OCR-lost Ephesians 14 opening and last page.
        self.assertIn('W Efezie'.lower(), passage('Ef', '0', '1').lower())
        self.assertTrue(passage('Ef', '14', '1').startswith('I niema w tem'))
        self.assertIn('kościół katolicki', passage('Smyr', '8', '2'))
        self.assertIn('24 sierpnia', passage('Rz', '10', '2'))
        self.assertTrue(passage('Pol', '8', '3').endswith('Żegnajcie w Panu!'))
        # Print marginal numbering, not the more granular references in other editions.
        self.assertIn('Jeśli już ci', passage('Ef', '16', '1'))
        self.assertIn('Ducha Świętego.', passage('Ef', '18', '2'))
        self.assertTrue(passage('Tral', '8', '1').endswith('Krew Pańska.'))
        self.assertTrue(passage('Tral', '8', '2').startswith('Nikt z Was'))
        self.assertIn('Po swem zmartwychwstaniu', passage('Smyr', '3', '2'))
        self.assertIn('A nazwiska ich', passage('Smyr', '5', '2'))
        self.assertIn('włódarze', passage('Pol', '6', '1'))
        self.assertIn('Wypadałoby', passage('Pol', '7', '1'))
        self.assertTrue(passage('Pol', '7', '2').startswith('Chrześcijanin sam'))
        result = self.db.execute("""SELECT p.work_id,p.division_id,p.ref FROM literature_fts
            JOIN passages p ON p.rowid=literature_fts.rowid WHERE literature_fts MATCH ?
            AND p.edition_id='lisiecki-1924-pl'""", ('"kosciol katolicki"',)).fetchall()
        self.assertIn(('Smyr', '8', '2'), result)

    def test_add_author_with_reused_work_id_by_metadata(self):
        existing = json.loads((ROOT / 'data/build/literature-catalog.json').read_text())[0]
        added = copy.deepcopy(existing)
        added.update(author_id='fixture', name_en='Test author', classification='unclassified')
        added['works'] = [{'work_id':'Ef', 'title_en':'Test work','title_pl':'Test'}]
        sources = self.folder / 'fixture-sources'
        (sources / 'Ef').mkdir(parents=True)
        (sources / 'Ef/0.yml').write_text('"Ef0,1": "The third author."\n')
        added['sources'] = [dict(added['sources'][0], directory=str(sources), language='en', edition_id='en')]
        catalog = self.folder / 'fixture-catalog.json'
        catalog.write_text(json.dumps([existing, added]))
        output = self.folder / 'fixture.sqlite3'
        literature.build(output, catalog)
        with sqlite3.connect(output) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM works WHERE work_id='Ef'").fetchone()[0], 2)
            self.assertEqual(db.execute("SELECT text FROM passages WHERE author_id='fixture'").fetchone()[0], 'The third author.')
            self.assertGreater(db.execute("SELECT count(*) FROM passages WHERE author_id='ignatius' AND work_id='Ef'").fetchone()[0], 1)
