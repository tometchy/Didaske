"""Regression tests for the protected desktop publisher's ordering policy."""
import importlib.util
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "release_order", Path(__file__).resolve().parents[1] / "scripts/release-order.py"
)
policy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(policy)

REPO = "example/Didaske"


def release(tag, *, draft=False, prerelease=False):
    return {"tag_name": tag, "draft": draft, "prerelease": prerelease}


class ReleaseOrderTests(unittest.TestCase):
    def test_numeric_order_and_retry(self):
        self.assertTrue(policy.may_publish("v0.1.100", "v0.1.99"))
        self.assertFalse(policy.may_publish("v0.1.99", "v0.1.100"))
        self.assertTrue(policy.may_publish("v0.1.100", "v0.1.100"))
        self.assertTrue(policy.may_publish("v0.1.1", None))
        self.assertTrue(policy.may_publish("v0.2.0", "v0.1.999"))

    def test_invalid_candidate_tags(self):
        for tag in ("flatpak-alpha-123-1", "v0.1.57-owner-test.1", "v0.1.001", ""):
            with self.subTest(tag=tag), self.assertRaises(ValueError):
                policy.may_publish(tag, "v0.1.147")

    @patch.object(policy.subprocess, "check_output")
    def test_history_numeric_order_excludes_drafts_and_prereleases(self, output):
        output.return_value = json.dumps([
            [release("v0.1.126", draft=True),
             release("v0.1.57-owner-test.1", draft=True, prerelease=True),
             release("v0.1.99"), release("v0.1.999", draft=True),
             release("flatpak-alpha-123-1", prerelease=True)],
            [release("v0.1.148"), release("v0.1.150", prerelease=True),
             release("v0.1.147")],
        ])
        self.assertEqual(policy.highest_stable(REPO), "v0.1.148")
        output.assert_called_once_with(
            ["gh", "api", "--paginate", "--slurp",
             f"repos/{REPO}/releases?per_page=100"], text=True
        )

    @patch.object(policy.subprocess, "check_output", return_value="[[]]")
    def test_first_release_history(self, output):
        self.assertIsNone(policy.highest_stable(REPO))

    @patch.object(policy.subprocess, "check_output",
                  side_effect=subprocess.CalledProcessError(1, ["gh"]))
    def test_history_failure_is_not_empty_history(self, output):
        with self.assertRaises(subprocess.CalledProcessError):
            policy.highest_stable(REPO)

    @patch.object(policy.subprocess, "run")
    def test_latest_validates_stable_and_distinguishes_failure(self, run):
        run.return_value = subprocess.CompletedProcess([], 0, json.dumps(
            release("v0.1.148")), "")
        self.assertEqual(policy.latest(REPO), "v0.1.148")
        run.return_value = subprocess.CompletedProcess([], 1, "", "gh: Not Found (HTTP 404)\n")
        self.assertIsNone(policy.latest(REPO))
        run.return_value = subprocess.CompletedProcess([], 1, "", "gh: HTTP 403")
        with self.assertRaises(RuntimeError):
            policy.latest(REPO)

    @patch.object(policy, "latest", return_value="v0.1.126")
    @patch.object(policy, "highest_stable", return_value="v0.1.148")
    def test_misconfigured_latest_pointer_cannot_downgrade(self, highest, latest):
        self.assertEqual(policy.publication_floor(REPO), "v0.1.148")

    @patch.object(policy, "publication_floor", return_value="v0.1.147")
    @patch.object(policy, "latest", return_value="v0.1.147")
    @patch.object(policy.subprocess, "run")
    def test_verified_candidate_promotes_only_latest(self, run, latest, floor):
        policy.promote_verified(REPO, "v0.1.148")
        run.assert_called_once_with(
            ["gh", "release", "edit", "v0.1.148", "--repo", REPO,
             "--prerelease=false", "--latest"], check=True
        )

    @patch.object(policy, "publication_floor", return_value="v0.1.148")
    @patch.object(policy.subprocess, "run")
    def test_late_candidate_cannot_downgrade(self, run, floor):
        policy.promote_verified(REPO, "v0.1.147")
        run.assert_not_called()

    @patch.object(policy, "publication_floor", return_value="v0.1.147")
    @patch.object(policy, "latest", return_value="v0.1.149")
    @patch.object(policy.subprocess, "run")
    def test_latest_advancing_during_promotion_cannot_downgrade(self, run, latest, floor):
        policy.promote_verified(REPO, "v0.1.148")
        run.assert_not_called()

    @patch.object(policy, "publication_floor", return_value="v0.1.148")
    @patch.object(policy, "latest", return_value="v0.1.148")
    @patch.object(policy.subprocess, "run")
    def test_retry_latest_does_not_edit_published_release(self, run, latest, floor):
        policy.promote_verified(REPO, "v0.1.148")
        run.assert_not_called()

    @patch.object(policy, "publication_floor", side_effect=RuntimeError("unavailable"))
    @patch.object(policy.subprocess, "run")
    def test_failed_release_read_cannot_promote(self, run, floor):
        with self.assertRaises(RuntimeError):
            policy.promote_verified(REPO, "v0.1.148")
        run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
