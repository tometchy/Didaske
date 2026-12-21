"""Regression tests for extending the verified Pages tar without altering the site."""
import importlib.util
from pathlib import Path
import tarfile
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('flatpak_pages', Path(__file__).resolve().parents[1] / 'app/scripts/append-flatpak-pages.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class AssembleTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / 'pages.tar'
        self.out = self.root / 'out.tar'
        site = self.root / 'site'
        site.mkdir()
        (site / 'index.html').write_text('existing page')
        with tarfile.open(self.source, 'w', format=tarfile.GNU_FORMAT) as tar:
            tar.add(site, arcname='.')
        self.flatpak = self.root / 'flatpak'
        (self.flatpak / 'repo').mkdir(parents=True)
        for file in ('repo/config', 'repo/summary', 'repo/summary.sig', 'didaske.flatpakrepo', 'version.txt', 'version.txt.asc'):
            (self.flatpak / file).write_text(file)

    def test_preserve_site_and_hidden_regular_files(self):
        (self.flatpak / 'repo/.hidden').write_text('hidden')
        (self.flatpak / 'repo/hardlink').hardlink_to(self.flatpak / 'repo/.hidden')
        module.assemble(self.source, self.flatpak, self.out, 100000)
        original, _ = module.members(self.source)
        final, _ = module.members(self.out)
        self.assertTrue(all(final.get(name) == value for name, value in original.items()))
        with tarfile.open(self.out) as tar:
            for name in ('./flatpak/repo/.hidden', './flatpak/repo/hardlink'):
                self.assertTrue(tar.getmember(name).isfile())
                self.assertEqual(tar.extractfile(name).read(), b'hidden')

    def test_reject_symlink_and_preserve_existing_output(self):
        self.out.write_bytes(b'old')
        (self.flatpak / 'repo/link').symlink_to('/etc/passwd')
        with self.assertRaises(ValueError):
            module.assemble(self.source, self.flatpak, self.out, 100000)
        self.assertEqual(self.out.read_bytes(), b'old')

    def test_split_preserves_site_and_signed_redirect_metadata(self):
        for subdir in ('objects', 'deltas'):
            objects = self.flatpak / 'repo' / subdir / 'ab'
            objects.mkdir(parents=True)
            (objects / 'large').write_bytes(b'x' * 1000)
        (self.flatpak / 'repo/summary.idx').write_bytes(b'index')
        module.assemble(self.source, self.flatpak, self.out, 100000, split=True)
        original, _ = module.members(self.source)
        final, size = module.members(self.out)
        self.assertTrue(all(final.get(name) == value for name, value in original.items()))
        self.assertIn('./flatpak/repo/summary.sig', final)
        self.assertIn('./flatpak/repo/summary.idx', final)
        self.assertFalse(any(name.startswith(('./flatpak/repo/objects/', './flatpak/repo/deltas/')) for name in final))
        full = self.root / 'full.tar'
        module.assemble(self.source, self.flatpak, full, 100000)
        self.assertEqual(module.members(full)[1] - size, 2000)

    def test_reject_size_limit(self):
        with self.assertRaises(ValueError):
            module.assemble(self.source, self.flatpak, self.out, 1)
        self.assertFalse(self.out.exists())

if __name__ == '__main__':
    unittest.main()

