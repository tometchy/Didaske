import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'data/build'))
sys.path.insert(0, str(ROOT / 'tests/data'))
from snapshot import load_tags, tag_filename_key
from tag_reference import check_tag_rows


class SharedTagSnapshotTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo = Path(self.tmp.name)
        self.tags = self.repo / 'tags'
        self.tags.mkdir()
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.executescript((ROOT / 'data/build/schema.sql').read_text())
        self.db.execute("INSERT INTO sources VALUES ('KJV','en','KJV','bible','','','','{}')")
        self.db.execute("INSERT INTO books VALUES ('John','J','John','Jan',1)")
        self.db.execute("INSERT INTO source_books VALUES ('KJV','John')")
        self.db.executemany("INSERT INTO verses VALUES ('KJV','John',3,?,'')", [(16,), (17,)])
        self.db.execute("INSERT INTO fathers_works VALUES ('Ef','Ephesians',1)")
        self.db.execute("INSERT INTO fathers_passages VALUES ('Ef',0,1,'')")
        self.file = self.tags / 'Łaska.md'

    def test_new_tag_with_overlapping_ranges_and_fathers(self):
        raw = '---\r\nfragments:\r\n  - J3,16-17\r\n  - J3,16\r\n  - Ignatius/Ef0,1\r\n---\r\n\r\n# Grace\r\n\r\nA **description**.\r\n'
        self.file.write_bytes(raw.encode())
        load_tags(self.db, self.repo, {'J': 'John'})
        counts = check_tag_rows(self.db, self.tags)
        self.assertEqual(counts, dict(tags=1, tag_ranges=3, tag_verses=2, tag_fathers=1))
        self.assertEqual(self.db.execute('SELECT markdown FROM tags').fetchone()[0], raw)
        self.db.execute("DELETE FROM tag_verses WHERE verse=16")
        with self.assertRaisesRegex(ValueError, 'tag_verses'):
            check_tag_rows(self.db, self.tags)

    def test_replaced_title_and_removed_file_make_old_snapshot_invalid(self):
        self.file.write_text('---\nfragments:\n  - J3,16\n---\n# Initial', encoding='utf-8')
        load_tags(self.db, self.repo, {'J': 'John'})
        self.file.write_text(self.file.read_text().replace('Initial', 'Revised'), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'tags differs'):
            check_tag_rows(self.db, self.tags)
        self.file.unlink()
        with self.assertRaisesRegex(ValueError, 'tags differs'):
            check_tag_rows(self.db, self.tags)

    def test_rejects_reserved_and_case_duplicate_names(self):
        with self.assertRaisesRegex(ValueError, 'Invalid tag file'):
            tag_filename_key(self.tags / 'COM¹.md')
        self.assertEqual(tag_filename_key(self.tags / 'Faith.md'), tag_filename_key(self.tags / 'faith.md'))


    def test_rejects_missing_verse(self):
        self.file.write_text('---\nfragments:\n  - J3,17-18\n---\n# Test', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'Missing tagged reference'):
            load_tags(self.db, self.repo, {'J': 'John'})
