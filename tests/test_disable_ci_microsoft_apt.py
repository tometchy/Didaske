import importlib.util
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "disable_ci_microsoft_apt",
    Path(__file__).resolve().parents[1] / "scripts" / "disable-ci-microsoft-apt.py",
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class MicrosoftAptTests(unittest.TestCase):
    def test_list_only_disables_exact_microsoft_host(self):
        microsoft = "deb [arch=amd64 signed-by=/key] https://packages.microsoft.com/ubuntu/24.04/prod noble main\n"
        ubuntu = "deb http://archive.ubuntu.com/ubuntu noble main\n"
        other = "deb https://packages.microsoft.com.example.org/repo noble main\n"
        original = ubuntu + microsoft + other
        expected = ubuntu + "# Disabled in Didaske CI: " + microsoft + other
        self.assertEqual(MODULE.filter_list(original), expected)
        self.assertEqual(MODULE.filter_list(expected), expected)

    def test_deb822_preserves_other_stanzas_and_mixed_uris(self):
        ubuntu = "Types: deb\nURIs: http://archive.ubuntu.com/ubuntu\nSuites: noble\nComponents: main\n"
        microsoft = "Types: deb\nURIs: https://packages.microsoft.com/ubuntu/24.04/prod\nSuites: noble\n"
        mixed = "Types: deb\nURIs: https://packages.microsoft.com/other\n https://example.org/repo\nSuites: noble\n"
        result = MODULE.filter_sources(ubuntu + "\n" + microsoft + "\n" + mixed)
        self.assertIn(ubuntu, result)
        self.assertNotIn("packages.microsoft.com", result)
        self.assertIn("URIs: https://example.org/repo\nSuites: noble", result)
        self.assertEqual(MODULE.filter_sources(result), result)

    def test_source_discovery_and_idempotence(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            parts = root / "sources.list.d"
            parts.mkdir()
            main = root / "sources.list"
            main.write_text("deb https://packages.microsoft.com/repo noble main\n")
            ubuntu = parts / "ubuntu.sources"
            ubuntu.write_text("Types: deb\nURIs: http://archive.ubuntu.com/ubuntu\nSuites: noble\n")
            feed = parts / "custom-name.sources"
            feed.write_text("Types: deb\nURIs: https://packages.microsoft.com/repo\nSuites: noble\n")
            ignored = parts / "disabled.list.save"
            ignored.write_text("deb https://packages.microsoft.com/repo noble main\n")
            before = ubuntu.read_text(), ignored.read_text()
            MODULE.disable_microsoft_sources(root)
            self.assertTrue(main.read_text().startswith("# Disabled"))
            self.assertEqual(feed.read_text(), "")
            self.assertEqual((ubuntu.read_text(), ignored.read_text()), before)
            first = main.read_text()
            MODULE.disable_microsoft_sources(root)
            self.assertEqual(main.read_text(), first)


if __name__ == "__main__":
    unittest.main()
