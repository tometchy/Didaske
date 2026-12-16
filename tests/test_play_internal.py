import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("publisher", pathlib.Path(__file__).resolve().parents[1] / "scripts/publish-play-internal.py")
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

class PlayInternalTests(unittest.TestCase):
    def exercise(self, existing, uploaded=42):
        calls = []
        def call(method, path, body=None, **kw):
            calls.append((method, path, body))
            if method == "POST" and path == publisher.BASE:
                return {"id": "test"}
            if method == "GET":
                return {"releases": [{"versionCodes": existing}]}
            if "uploadType" in path:
                return {"versionCode": uploaded}
            return {}
        return calls, lambda: publisher.publish(call, pathlib.Path("test.aab"), 42)

    def test_internal_only(self):
        calls, run = self.exercise(["41"])
        run()
        update = next(c for c in calls if c[0] == "PUT")
        self.assertTrue(update[1].endswith("/tracks/internal"))
        self.assertEqual(update[2]["releases"], [{"versionCodes": ["42"], "status": "completed"}])
        self.assertTrue(calls[-1][1].endswith(":commit"))

    def test_no_downgrade_or_duplicate(self):
        for version in ("42", "43"):
            calls, run = self.exercise([version])
            run()
            self.assertEqual([c[0] for c in calls], ["POST", "GET", "DELETE"])

    def test_wrong_upload_version_does_not_commit(self):
        calls, run = self.exercise(["41"], 43)
        with self.assertRaises(RuntimeError):
            run()
        self.assertEqual(calls[-1][0], "DELETE")
        self.assertFalse(any(c[0] == "PUT" for c in calls))
