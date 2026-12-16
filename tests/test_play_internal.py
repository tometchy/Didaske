import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("publisher", pathlib.Path(__file__).resolve().parents[1] / "scripts/publish-play-internal.py")
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

class PlayDistributionTests(unittest.TestCase):
    def exercise(self, internal=("41",), production=("40",), uploaded=42,
                 bundles=(), channel="internal", internal_name="internal",
                 internal_status="completed", reject_commit=False):
        calls = []
        def call(method, path, body=None, **kw):
            calls.append((method, path, body))
            if method == "POST" and path == publisher.BASE:
                return {"id": "test"}
            if path.endswith("/tracks") and method == "GET":
                return {"tracks": [
                    {"track": internal_name, "releases": [{"versionCodes": list(internal), "status": internal_status}]},
                    {"track": "production", "releases": [{"versionCodes": list(production), "status": "completed"}]}]}
            if path.endswith("/bundles") and method == "GET":
                return {"bundles": [{"versionCode": code} for code in bundles]}
            if "uploadType" in path:
                return {"versionCode": uploaded}
            if ":commit" in path and reject_commit:
                raise RuntimeError("Google rejected the release")
            return {}
        return calls, lambda: publisher.publish(call, pathlib.Path("test.aab"), 42, channel)

    def test_internal_only(self):
        for name in ("internal", "qa"):
            calls, run = self.exercise(internal_name=name)
            run()
            update = next(c for c in calls if c[0] == "PUT")
            self.assertTrue(update[1].endswith("/tracks/" + name))
            self.assertEqual(update[2]["releases"], [{"versionCodes": ["42"], "status": "completed"}])
            self.assertTrue(calls[-1][1].endswith(":commit"))

    def test_no_downgrade_or_duplicate(self):
        for version in ("42", "43"):
            calls, run = self.exercise(internal=(version,))
            run()
            self.assertEqual([c[0] for c in calls], ["POST", "GET", "DELETE"])
            calls, run = self.exercise(internal=("42",), production=(version,), channel="production")
            run()
            self.assertEqual([c[0] for c in calls], ["POST", "GET", "DELETE"])

    def test_wrong_upload_version_does_not_commit(self):
        calls, run = self.exercise(uploaded=43)
        with self.assertRaises(RuntimeError):
            run()
        self.assertEqual(calls[-1][0], "DELETE")
        self.assertFalse(any(c[0] == "PUT" for c in calls))

    def test_resume_existing_bundle_without_duplicate_upload(self):
        calls, run = self.exercise(bundles=(42,), internal=("42",), internal_status="draft")
        run()
        self.assertFalse(any("uploadType" in c[1] for c in calls))
        self.assertTrue(any(c[0] == "PUT" for c in calls))

    def test_production_promotes_same_bundle_and_requests_review(self):
        calls, run = self.exercise(internal=("42",), channel="production")
        run()
        self.assertFalse(any("uploadType" in c[1] for c in calls))
        update = next(c for c in calls if c[0] == "PUT")
        self.assertTrue(update[1].endswith("/tracks/production"))
        self.assertEqual(update[2]["releases"], [{"versionCodes": ["42"], "status": "completed"}])
        self.assertTrue(calls[-1][1].endswith(":commit?changesNotSentForReview=false"))

    def test_production_requires_completed_internal(self):
        for version, status in (("41", "completed"), ("42", "draft")):
            calls, run = self.exercise(internal=(version,), internal_status=status, channel="production")
            with self.assertRaises(RuntimeError):
                run()
            self.assertFalse(any(c[0] == "PUT" for c in calls))
            self.assertEqual(calls[-1][0], "DELETE")

    def test_superseded_internal_candidate_does_not_reach_production(self):
        calls, run = self.exercise(internal=("43",), channel="production")
        run()
        self.assertFalse(any(c[0] == "PUT" for c in calls))

    def test_review_rejection_is_not_silently_saved_as_draft(self):
        calls, run = self.exercise(internal=("42",), channel="production", reject_commit=True)
        with self.assertRaises(RuntimeError):
            run()
        self.assertEqual(calls[-1][0], "DELETE")
        self.assertEqual(sum(":commit" in c[1] for c in calls), 1)
