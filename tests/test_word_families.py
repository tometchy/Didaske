"""Protect the distinction between affirmative derivations and other references."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "data/build"))
from word_families import derivations


class WordFamilies(unittest.TestCase):
    def test_only_explicit_greek_derivations_enter_the_index(self):
        greek = '<strongsref language="GREEK" strongs="25"/>'
        notes = [
            f"from {greek};", f"probably from {greek};", f"compare {greek};",
            f"from the same as {greek};", f"from a presumed derivative of {greek};",
            f"from {greek.replace('GREEK', 'HEBREW')};",
            f"from {greek} and <greek/>;", f"from {greek} (compare {greek});"
        ]
        rows = "".join(f'<entry strongs="{number}"><strongs_derivation>{note}</strongs_derivation>'
                       f'<strongs_def>see {greek}</strongs_def></entry>'
                       for number, note in enumerate(notes, 26))
        self.assertEqual(list(derivations(f"<dictionary><entries>{rows}</entries></dictionary>")),
                         [(26, [25])])
