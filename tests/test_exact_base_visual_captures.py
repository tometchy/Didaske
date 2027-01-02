import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT=Path(__file__).resolve().parents[1]/"scripts/exact-base-visual-captures.py"
spec=importlib.util.spec_from_file_location("exact_base",SCRIPT)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class FreshCaptures(unittest.TestCase):
    def test_inventory_and_hashes(self):
        old=Path.cwd()
        with tempfile.TemporaryDirectory() as d:
            try:
                os.chdir(d)
                p=Path("tests/visual/baseline/desktop/pl-view.png")
                p.parent.mkdir(parents=True)
                p.write_bytes(b"old")
                with patch.object(m,"tracked",return_value=[str(p)]):
                    m.prepare()
                    self.assertFalse(p.exists())
                    with self.assertRaises(ValueError):
                        m.collect("out","a"*40,1,1)
                    raw=b"\x89PNG\r\n\x1a\nfresh"
                    p.write_bytes(raw)
                    m.collect("out","a"*40,1,1)
                    self.assertEqual((Path("out")/p).read_bytes(),raw)
                    self.assertTrue(Path("out/manifest.json").is_file())
            finally:
                os.chdir(old)

    def test_untracked_snapshot_rejected(self):
        with patch.object(m,"tracked",return_value=["tracked"]),patch.object(m,"current",return_value=["different"]):
            with self.assertRaises(ValueError):
                m.prepare()
