"""Verify every record of the pinned, unaltered CC0 Swete transcription."""
import csv
import json
import sqlite3
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'data/build'))
from lxx import (anchored_records, import_lxx, manifest, parse_book,
                 read_edition, read_records, reference_metadata)


class SeptuagintTests(unittest.TestCase):
    def test_pinned_inventory_and_source_text(self):
        rows = list(read_records(ROOT))
        self.assertEqual(len(rows), 29389)
        self.assertEqual(len({r[0] for r in rows}), 55)
        self.assertEqual(sum(b['records'] for b in manifest(ROOT)['books']), 29389)
        # Compare with an independent TSV reader, including all source labels,
        # exact Unicode strings and record order; never accept textual edits.
        expected = []
        for book in manifest(ROOT)['books']:
            with (ROOT / 'input-raw/lxx' / book['file']).open(encoding='utf-8', newline='') as stream:
                expected.extend((book['id'], int(r['chapter']), r['verse'], r['text'])
                                for r in csv.DictReader(stream, delimiter='\t'))
        self.assertEqual([(b,c,l,t) for b,c,_,l,_,t in rows], expected)
        verses = {(b,c,l): t for b,c,_,l,_,t in rows}
        self.assertEqual(verses['LXX-GEN',1,'1'],
                         'ΕΝ ΑΡΧΗ ἐποίησεν ὁ θεὸς τὸν οὐρανὸν καὶ τὴν γῆν.')
        self.assertIn('ἑπτακόσια', verses['LXX-GEN',5,'10'])
        self.assertIn('εὐλογητὸς Κύριος', verses['LXX-GEN',24,'31'])
        self.assertIn('τῷ βασιλεῖ Σαλωμών', verses['LXX-1KI',4,'27'])
        self.assertIn('Τοῦ κυρίου ἡ γῆ', verses['LXX-PSA',23,'1'])
        self.assertIn('Μικρὸς ἤμην', verses['LXX-PSA',151,'1'])
        self.assertTrue(verses['LXX-LAM',1,'1'].startswith('ΚΑΙ ἐγένετο'))
        self.assertIn('Προσευχὴ Μαννασσή', verses['LXX-ODE',8,'1'])
        # Swete vol. II p. 417 and vol. III pp. 672, 687:
        # printed main-text readings, distinct from the critical apparatus.
        self.assertNotIn(('LXX-PRO',1,'16'), verses)
        self.assertIn(('LXX-PRO',1,'17'), verses)
        for chapter, verse in [(4,'19'),(9,'13')]:
            self.assertIn('μιερὸς', verses['LXX-2MA',chapter,verse])
        self.assertEqual(max(c for b,c,_,_,_,_ in rows if b=='LXX-EZR'),23)
        self.assertEqual([l for b,c,_,l,_,_ in rows if b=='LXX-JOS' and c==20],
                         ['1','2','3','7','8','9'])

    def test_non_numeric_labels_and_transpositions_are_not_text_edits(self):
        header = 'chapter\tverse\ttext\n'
        with self.assertRaises(ValueError):
            list(parse_book(header + '1\t1\tα\n1\t1\tβ'))
        with self.assertRaises(ValueError):
            list(parse_book(header + '1\tbogus\tα'))
        rows = [(1,'2a','α'),(1,'3','β'),(1,'2b','γ'),(1,'4-5','δ')]
        anchored = list(anchored_records(rows))
        self.assertEqual([(c,l,t) for c,_,l,_,t in anchored],rows)
        self.assertEqual([r[3] for r in anchored],[1,2,3,4])
        self.assertEqual(len({r[1] for r in anchored}),4)
        self.assertEqual(anchored[1][1],3)
        self.assertEqual(anchored[3][1],4)

    def test_snapshot_insert_and_ordered_reader(self):
        with sqlite3.connect(':memory:') as db:
            db.executescript((ROOT / 'data/build/schema.sql').read_text())
            metadata = reference_metadata(ROOT)
            db.execute("INSERT INTO sources VALUES ('LXX','grc','LXX','bible','manifest','abc','CC0',?)",
                       (json.dumps(metadata),))
            db.execute("INSERT INTO books VALUES ('Gen','Rdz','Genesis','Rodzaju',1)")
            import_lxx(db, ROOT, 66)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM verses WHERE source_id='LXX'").fetchone(),(29389,))
            self.assertEqual(db.execute("SELECT COUNT(*) FROM verses WHERE book_id='Gen'").fetchone(),(0,))
            self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(),[])
            q = json.loads((ROOT / 'app/src/queries.json').read_text())['chapter']
            for book, ch in [('LXX-GEN',31),('LXX-GEN',35),('LXX-ESG',1),('LXX-EXO',36)]:
                expected = [(a,t,l,o) for b,c,a,l,o,t in read_records(ROOT) if b == book and c == ch]
                actual = [(a,t,l,o) for a,t,_,l,o in db.execute(q,('LXX',book,ch))]
                self.assertEqual(actual,expected)
            self.assertEqual(db.execute(q,('LXX','LXX-GEN',1)).fetchone()[3:],(None,None))
            record = next(row for row in read_records(ROOT) if row[:2] == ('LXX-GEN',31) and row[3] == '48b')
            book, chapter, anchor, label, order, text = record
            db.execute("INSERT INTO search_documents VALUES (1,'verse','LXX',?,?,?,?,?)",
                       (book,chapter,anchor,text,'needle'))
            db.execute("INSERT INTO corpus_fts(corpus_fts) VALUES ('rebuild')")
            db.row_factory = sqlite3.Row
            search = json.loads((ROOT / 'app/src/queries.json').read_text())['filteredBibleSearchPage']
            hit = db.execute(search, ('needle','LXX','LXX-Rdz','grc',50,0)).fetchone()
            self.assertEqual((hit['verse'],hit['verse_label'],hit['verse_order'],hit['text']),
                             (anchor,label,order,text))
            self.assertEqual(len(list(read_edition(ROOT))),29389)
            # Tags render each edition separately. LXX reference labels and
            # printed order are independent of synthetic numeric route IDs.
            db.execute("INSERT INTO sources VALUES ('TNP','pl','TNP','bible','test','abc','test','{}')")
            db.execute("INSERT INTO source_books VALUES ('TNP','Gen')")
            db.executemany("INSERT INTO verses VALUES (?,?,?,?,?)",
                           [('TNP','Gen',31,v,'fixture') for v in (47,48,49)])
            db.execute("INSERT INTO tags VALUES ('mixed','Mixed','','')")
            lxx_rows = [(b,c,a,l,o) for b,c,a,l,o,_ in read_records(ROOT)
                        if (b,c) == ('LXX-GEN',31) and l in ('48a','47','48b')]
            db.executemany("INSERT INTO tag_verses VALUES ('mixed',?,?,?)",
                           [('Gen',31,v) for v in (47,48,49)]
                           + [(b,c,a) for b,c,a,_,_ in lxx_rows])
            tag_query = json.loads((ROOT / 'app/src/queries.json').read_text())['greekTagTexts']
            results = db.execute(tag_query, ('mixed',)).fetchall()
            self.assertEqual([r['verse'] for r in results if r['source_id']=='TNP'],
                             [47,48,49])
            self.assertEqual([r['verse_label'] for r in results if r['source_id']=='LXX'],
                             ['48a','47','48b'])


if __name__ == '__main__':
    unittest.main()
