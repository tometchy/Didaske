import importlib.util
import pathlib
import unittest
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError

spec = importlib.util.spec_from_file_location(
    "retry_ios", pathlib.Path(__file__).resolve().parents[1] / "scripts/retry-unstarted-ios.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

NOW = datetime(2026, 12, 30, 16, tzinfo=timezone.utc)
BASE, HEAD, REPO = "a" * 40, "b" * 40, 123
PR = {"number": 126, "state": "open", "draft": True,
      "head": {"sha": HEAD, "ref": "codex/example", "repo": {"id": REPO}},
      "base": {"sha": BASE, "ref": "master", "repo": {"id": REPO}}}
RUN = {"id": 52770740330, "event": "pull_request", "head_sha": HEAD,
       "head_branch": PR["head"]["ref"], "head_repository": {"id": REPO},
       "status": "completed", "conclusion": "failure", "run_attempt": 1,
       "created_at": "2026-12-30T14:31:58Z", "updated_at": "2026-12-30T14:46:58Z",
       "pull_requests": [deepcopy(PR)]}
# Runner metadata observed in job 163334566823, including the misleading
# started_at (equal to created_at despite no runner or steps).
JOB = {"id": 163334566823, "run_id": RUN["id"], "name": m.PR_JOB,
       "status": "completed", "conclusion": "cancelled",
       "created_at": RUN["created_at"], "started_at": RUN["created_at"],
       "completed_at": RUN["updated_at"], "runner_id": 0, "runner_name": "",
       "steps": [], "labels": ["macos-26"]}


class FakeAPI:
    def __init__(self):
        self.prs = [deepcopy(PR)]
        self.current_pr = deepcopy(PR)
        self.sha = BASE
        self.pr_runs = [deepcopy(RUN)]
        self.master_runs = []
        self.jobs = {RUN["id"]: [deepcopy(JOB)]}
        self.writes = []
        self.reject = None

    def request(self, path, method="GET"):
        if method == "POST":
            self.writes.append(path)
            if self.reject:
                raise HTTPError(path, self.reject, "rejected", None, None)
            return
        if path == "":
            return {"id": REPO, "default_branch": "master"}
        if path == "/branches/master":
            return {"commit": {"sha": self.sha}}
        if path.startswith("/pulls/"):
            return deepcopy(self.current_pr)
        if path.startswith("/actions/jobs/"):
            job_id = int(path.rsplit("/", 1)[1])
            return deepcopy(next(j for jobs in self.jobs.values() for j in jobs if j["id"] == job_id))
        raise AssertionError(path)

    def list(self, path, key=None):
        if path.startswith("/pulls?"):
            return deepcopy(self.prs)
        if path.startswith("/actions/workflows/pr-verification.yml/"):
            return deepcopy(self.pr_runs)
        if path.startswith("/actions/workflows/mobile.yml/"):
            return deepcopy(self.master_runs)
        if path.startswith("/actions/runs/"):
            self.assert_latest(path)
            return deepcopy(self.jobs.get(int(path.split("/")[3]), []))
        raise AssertionError(path)

    @staticmethod
    def assert_latest(path):
        assert path.endswith("/jobs?filter=latest"), path


class RetryTests(unittest.TestCase):
    def setUp(self):
        self.api = FakeAPI()

    def check(self, expected, errors=0):
        self.assertEqual(m.reconcile(self.api, NOW), errors)
        self.assertEqual(self.api.writes, expected)

    def test_real_unassigned_job(self):
        self.check([f"/actions/jobs/{JOB['id']}/rerun"])

    def test_terminal_failure_variants(self):
        for result in m.FAILED:
            with self.subTest(result=result):
                self.assertTrue(m.unstarted_ios(dict(JOB, conclusion=result), m.PR_JOB, RUN["id"]))

    def test_never_retry_actual_execution_or_unknown_metadata(self):
        for change in (
            {"runner_id": 25}, {"runner_name": "GitHub Actions 1"},
            {"steps": [{"name": "Set up job", "status": "completed", "conclusion": "failure"}]},
            {"steps": [{"name": "Build", "conclusion": "failure"}]},
            {"steps": None}, {"labels": ["self-hosted", "macos-26"]},
            {"name": "mobile / mobile (android, ubuntu-24.04)"},
            {"status": "in_progress"}, {"conclusion": "success"}, {"conclusion": "skipped"},
        ):
            with self.subTest(change=change):
                self.assertFalse(m.unstarted_ios(dict(JOB, **change), m.PR_JOB, RUN["id"]))
        for key in ("runner_id", "runner_name", "steps", "labels"):
            job = dict(JOB)
            del job[key]
            self.assertFalse(m.unstarted_ios(job, m.PR_JOB, RUN["id"]))

    def test_duplicate_job_name_is_ambiguous(self):
        self.api.jobs[RUN["id"]].append(dict(JOB, id=1))
        self.check([])

    def test_superseding_current_run(self):
        for status, conclusion in (("completed", "success"), ("queued", None), ("in_progress", None)):
            with self.subTest(status=status):
                self.api.pr_runs = [RUN, dict(RUN, id=RUN["id"] + 1,
                                             created_at="2026-12-30T15:00:00Z",
                                             status=status, conclusion=conclusion)]
                self.check([])

    def test_old_head_or_other_pr_not_retried(self):
        self.api.pr_runs = [dict(RUN, head_sha="c" * 40),
                            dict(RUN, pull_requests=[]),
                            dict(RUN, pull_requests=[dict(PR, number=999)])]
        self.check([])

    def test_pr_closed_or_head_changes_before_retry(self):
        self.api.current_pr["state"] = "closed"
        self.check([])
        self.api.current_pr["state"] = "open"
        self.api.current_pr["head"]["sha"] = "c" * 40
        self.check([])

    def test_run_attempt_changed_before_retry(self):
        self.assertFalse(m.retry(self.api, RUN, m.PR_JOB, lambda: dict(RUN, run_attempt=2), NOW, "PR"))
        self.assertEqual(self.api.writes, [])

    def test_age_attempt_limit_and_cooldown(self):
        for change in ({"run_attempt": 51},
                       {"created_at": (NOW - timedelta(days=30)).isoformat()},
                       {"updated_at": (NOW - timedelta(minutes=4)).isoformat()},
                       {"updated_at": "invalid"}, {"conclusion": "success"}):
            self.assertFalse(m.eligible_run(dict(RUN, **change), NOW))
        self.assertTrue(m.eligible_run(dict(RUN, run_attempt=50), NOW))

    def test_current_master_push_and_manual_dispatch_only(self):
        self.api.prs = []
        for i, event, sha in ((1, "push", BASE), (2, "workflow_dispatch", BASE), (3, "push", HEAD)):
            self.api.master_runs.append(dict(RUN, id=i, event=event, head_sha=sha,
                                             head_branch="master", pull_requests=[]))
            self.api.jobs[i] = [dict(JOB, id=i, run_id=i, name=m.MASTER_JOB)]
        self.check(["/actions/jobs/1/rerun", "/actions/jobs/2/rerun"])

    def test_master_changes_before_retry(self):
        master = dict(RUN, id=1, event="push", head_sha=BASE,
                      head_branch="master", pull_requests=[])
        self.api.prs = []
        self.api.master_runs = [master]
        self.api.jobs[1] = [dict(JOB, id=1, run_id=1, name=m.MASTER_JOB)]
        # First call returns old master; the pre-write refresh returns new master.
        original = self.api.request
        calls = 0

        def request(path, method="GET"):
            nonlocal calls
            if path == "/branches/master":
                calls += 1
                return {"commit": {"sha": BASE if calls == 1 else HEAD}}
            return original(path, method)

        self.api.request = request
        self.check([])

    def test_permission_error_reported_and_conflict_rechecked_later(self):
        self.api.reject = 403
        self.check([f"/actions/jobs/{JOB['id']}/rerun"], errors=1)
        self.api.writes.clear()
        self.api.reject = 409
        self.check([f"/actions/jobs/{JOB['id']}/rerun"])

    def test_fork_with_explicit_pr_association(self):
        self.api.prs[0]["head"]["repo"]["id"] = 456
        self.api.current_pr = deepcopy(self.api.prs[0])
        self.api.pr_runs[0]["head_repository"]["id"] = 456
        self.api.pr_runs[0]["pull_requests"] = deepcopy(self.api.prs)
        self.check([f"/actions/jobs/{JOB['id']}/rerun"])


if __name__ == "__main__":
    unittest.main()
