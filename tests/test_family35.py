import sys
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'data/build'))
from family35 import COUNTS, EDITIONS, read_edition


class Family35Test(unittest.TestCase):
    def test_complete_local_editions(self):
        for edition in EDITIONS:
            with self.subTest(edition=edition):
                rows = read_edition(ROOT, edition)
                self.assertEqual(len(rows), COUNTS[edition])
                self.assertEqual(len({r[0] for r in rows}), 27)
                self.assertEqual(max(r[2] for r in rows if r[0]=='3John'), 15 if edition=='F35-GRC' else 14)
                self.assertGreater(sum(len(r[5]) for r in rows), 4000)
                for book, chapter, verse, text, runs, notes in rows:
                    self.assertEqual(''.join(r[2] for r in runs if r[1]=='text'), text)
                    self.assertEqual([r[4] for r in runs if r[1]=='footnoteRef'], [n[0] for n in notes])
                    self.assertTrue(all(0 <= n[4] <= n[5] <= len(text) for n in notes))
                    for note in notes:
                        self.assertEqual(ET.fromstring(note[3]).tag, 'f')

    def test_greek_source_strong_tags_are_preserved(self):
        rows = read_edition(ROOT, 'F35-GRC')
        tagged = [run for row in rows for run in row[4]
                  if run[1] == 'text' and run[6].startswith('usfx:strong:')]
        self.assertGreater(len(tagged), 130000)
        john = next(row for row in rows if row[:3] == ('John', 1, 1))
        self.assertEqual([(run[2], run[6]) for run in john[4]
                          if run[6].startswith('usfx:strong:')],
                         [(word, 'usfx:strong:' + number) for word, number in [
                             ('Ἐν','G1722'), ('ἀρχῇ','G0746'), ('ἦν','G1510'),
                             ('ὁ','G3588'), ('Λόγος','G3056'), ('καὶ','G2532'),
                             ('ὁ','G3588'), ('Λόγος','G3056'), ('ἦν','G1510'),
                             ('πρὸς','G4314'), ('τὸν','G3588'), ('Θεόν','G2316'),
                             ('καὶ','G2532'), ('Θεὸς','G2316'), ('ἦν','G1510'),
                             ('ὁ','G3588'), ('Λόγος','G3056')]])

    def test_first_verse_and_notes(self):
        grc = read_edition(ROOT, 'F35-GRC')[0]
        eng = read_edition(ROOT, 'F35-ENG')[0]
        self.assertEqual(grc[:3], ('Matt',1,1))
        self.assertEqual(eng[:3], ('Matt',1,1))
        self.assertEqual(len(grc[5]),2)
        self.assertEqual(len(eng[5]),1)
        self.assertIn('Ἰησοῦ Χριστοῦ',grc[3])
        self.assertIn('Jesus Christ',eng[3])
        self.assertIn('definite article',eng[5][0][2])


if __name__ == '__main__':
    unittest.main()
