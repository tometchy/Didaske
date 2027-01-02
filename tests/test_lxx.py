"""Verify the LXX importer against its pinned public-domain raw data."""
import sqlite3
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'data/build'))
from lxx import grouped_verses, import_lxx, introduction, manifest, parse_book, read_edition


class SeptuagintTests(unittest.TestCase):
    def test_pinned_inventory_and_native_versification(self):
        rows = list(read_edition(ROOT))
        self.assertEqual(len(rows), 28281)
        self.assertEqual(len({r[0] for r in rows}), 52)
        self.assertEqual(sum(b['records'] for b in manifest(ROOT)['books']), 28597)
        verses = {(b,c,v): t for b,c,v,t in rows}
        self.assertEqual(verses['LXX-GEN',1,1],
                         'ἘΝ ἀρχῇ ἐποίησεν ὁ Θεὸς τὸν οὐρανὸν καὶ τὴν γῆν.')
        self.assertIn('Τοῦ Κυρίου ἡ γῆ', verses['LXX-PSA',23,1])
        self.assertIn('Μικρὸς ἤμην', verses['LXX-PSA',151,1])
        self.assertTrue(introduction(ROOT).startswith('ΚΑΙ ἐγένετο'))
        self.assertIn('[1h] ΠΑΣΑ σοφία', verses['LXX-SIR',1,1])
        self.assertEqual(max(c for b,c,_,_ in rows if b=='LXX-EZR'),23)
        # Short Greek Joshua 20: the source omits vv. 4–6, not an import error.
        self.assertEqual([v for b,c,v,_ in rows if b=='LXX-JOS' and c==20],
                         [1,2,3,7,8,9])

    def test_duplicate_and_unknown_markup_rejected(self):
        with self.assertRaises(ValueError):
            list(parse_book(r'\Chap{1}\VS{1}α\VS{1}β'))
        with self.assertRaises(ValueError):
            list(parse_book(r'\Chap{1}\VS{1}\Unknown α'))
        self.assertEqual(grouped_verses([(1,'1','α'),(1,'1a','β')]),
                         [(1,1,'α [1a] β')])

    def test_snapshot_insert_is_isolated(self):
        with sqlite3.connect(':memory:') as db:
            db.executescript((ROOT / 'data/build/schema.sql').read_text())
            db.execute("INSERT INTO sources VALUES ('LXX','grc','LXX','bible','manifest','abc','PD','{}')")
            db.execute("INSERT INTO books VALUES ('Gen','Rdz','Genesis','Rodzaju',1)")
            import_lxx(db, ROOT, 66)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM verses WHERE source_id='LXX'").fetchone(),(28281,))
            self.assertEqual(db.execute("SELECT COUNT(*) FROM verses WHERE book_id='Gen'").fetchone(),(0,))
            self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(),[])


if __name__ == '__main__':
    unittest.main()
