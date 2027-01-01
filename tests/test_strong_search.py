"""Concordance search uses actual edition identifiers, never inferred alignment."""
import sqlite3
import sys
import unittest
from pathlib import Path

BUILD = Path(__file__).resolve().parents[1] / 'data/build'
sys.path.insert(0, str(BUILD))
from snapshot import load_search


class StrongSearchTest(unittest.TestCase):
    def test_explicit_tags_literal_text_and_exact_identifiers(self):
        with sqlite3.connect(':memory:') as db:
            db.executescript((BUILD / 'schema.sql').read_text())
            db.execute("INSERT INTO books VALUES ('Matt','Mt','Matthew','Mateusz',1)")
            values = [('TR', 'grc', 'σῶμα'), ('Tagged', 'en', 'body'),
                      ('Literal', 'en', 'G4983'), ('Untagged', 'en', 'body'),
                      ('OtherCode', 'en', 'G49830'), ('Hebrew', 'he', 'word')]
            for source, lang, text in values:
                db.execute("INSERT INTO sources VALUES (?,?,?,'bible','','','','{}')",
                           (source, lang, source))
                db.execute("INSERT INTO source_books VALUES (?,'Matt')", (source,))
                db.execute("INSERT INTO verses VALUES (?,'Matt',1,1,?)", (source, text))
            db.execute("INSERT INTO strong_tokens VALUES ('Matt',1,1,1,'σῶμα','σωμα',4983,NULL,NULL,NULL,NULL,NULL,'{}')")
            for source, ordinal, locator in [
                ('Tagged', 1, 'usfx:strong:G04983'),
                ('Tagged', 2, 'usfx:strong:g4983'),
                ('OtherCode', 1, 'usfx:strong:G49830'),
                ('Hebrew', 1, 'usfx:strong:H7225; G26'),
                ('Untagged', 1, 'other:G4983'),
            ]:
                db.execute("INSERT INTO verse_runs VALUES (?,'Matt',1,1,?,'text','body','[]',NULL,'body',?)",
                           (source, ordinal, locator))
            load_search(db)
            def hits(expression):
                return {source for source, in db.execute(
                    "SELECT d.source FROM corpus_fts JOIN search_documents d ON d.doc_id=corpus_fts.rowid "
                    "WHERE corpus_fts MATCH ? AND d.kind='verse'", (expression,))}
            self.assertEqual(hits('"g4983"'), {'TR', 'Tagged', 'Literal'})
            self.assertEqual(hits('(normalized : "g4983" OR annotations : "strongg4983" OR annotations : "entrystrongg4983")'),
                             {'TR', 'Tagged', 'Literal'})
            self.assertEqual(hits('annotations : "strongg4983"'), {'TR', 'Tagged'})
            self.assertEqual(hits('annotations : "strongg49830"'), {'OtherCode'})
            self.assertEqual(hits('annotations : "strongh7225" AND annotations : "strongg26"'), {'Hebrew'})
            self.assertEqual(db.execute("SELECT count(*) FROM corpus_fts WHERE corpus_fts MATCH ?",
                                        ('annotations : "strongg4983"',)).fetchone()[0], 2)


if __name__ == '__main__':
    unittest.main()
