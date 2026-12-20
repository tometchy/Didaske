import importlib.util
import pathlib
import unittest
from copy import deepcopy
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "dependency_automerge",
    pathlib.Path(__file__).resolve().parents[1] / "scripts/dependency-automerge.py",
)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

BASE, HEAD, REPO = "a" * 40, "b" * 40, 123
USER = {"login": m.BOT, "id": m.BOT_ID}
OWNER = {"login": "tometchy", "id": 39067049, "type": "User"}
PR = {
    "number": 61, "state": "open", "draft": False, "user": USER,
    "head": {"ref": "dependabot/cargo/update", "sha": HEAD, "repo": {"id": REPO}},
    "base": {"ref": "master", "sha": BASE, "repo": {"id": REPO}},
    "mergeable": True, "mergeable_state": "clean",
}
PROTECTION = {
    "required_status_checks": {"strict": True,
                               "checks": [{"context": g, "app_id": m.ACTIONS_APP} for g in m.GATES.values()]},
    "enforce_admins": {"enabled": True},
}
RUN = {
    "event": "pull_request", "head_sha": HEAD, "status": "completed", "conclusion": "success",
    "created_at": "2026-12-18T04:22:32Z", "id": 1,
    "pull_requests": [{"number": 61, "head": PR["head"], "base": PR["base"]}],
}
CHECKS = [{"name": g, "status": "completed", "conclusion": "success",
           "app": {"id": m.ACTIONS_APP}} for g in m.GATES.values()]


class FakeAPI:
    def __init__(self):
        self.pr = deepcopy(PR)
        self.protection = deepcopy(PROTECTION)
        self.runs = {w: [deepcopy(RUN)] for w in m.GATES}
        self.checks = deepcopy(CHECKS)
        self.commits = [{"sha": HEAD, "author": USER, "commit": {"verification": {"verified": True},
                                            "committer": {"date": "2026-12-18T04:22:24Z"}}}]
        self.files = [{"filename": "app/src-tauri/Cargo.lock", "status": "modified"}]
        self.base = BASE
        self.merge_base = BASE
        self.comments = []
        self.writes = []

    def request(self, path, method="GET", data=None):
        if method != "GET":
            self.writes.append((path, method, data))
            return {"merged": True, "sha": "c" * 40}
        if path == "":
            return {"id": REPO, "owner": OWNER}
        if path == "/branches/master/protection":
            return self.protection
        if path == "/branches/master":
            return {"commit": {"sha": self.base, "commit": {
                "committer": {"date": "2026-12-18T04:22:00Z"}}}}
        if path == "/pulls/61":
            return self.pr
        if path.startswith("/compare/"):
            return {"merge_base_commit": {"sha": self.merge_base}}
        raise AssertionError(path)

    def list(self, path, key=None):
        if path.startswith("/pulls?"):
            return [self.pr]
        if path.endswith("/files"):
            return self.files
        if path.endswith("/commits"):
            return self.commits
        if path.startswith("/actions/workflows/"):
            return self.runs[path.split("/")[3]]
        if "/check-runs?" in path:
            return self.checks
        if path == "/issues/61/comments":
            return self.comments
        raise AssertionError(path)


class DependencyAutomergeTests(unittest.TestCase):
    def setUp(self):
        self.api = FakeAPI()

    def test_merge_uses_exact_head(self):
        m.run(self.api)
        self.assertEqual(self.api.writes, [
            ("/pulls/61/merge", "PUT", {"sha": HEAD, "merge_method": "squash"})])

    def test_retries_unknown_mergeability_before_merging(self):
        request = self.api.request
        reads = 0

        def delayed(path, method="GET", data=None):
            nonlocal reads
            result = request(path, method, data)
            if path == "/pulls/61" and method == "GET":
                reads += 1
                if reads <= 2:
                    return {**result, "mergeable": None, "mergeable_state": "unknown"}
            return result

        self.api.request = delayed
        with patch.object(m.time, "sleep") as sleep:
            m.run(self.api)
        self.assertEqual(sleep.call_count, 2)
        self.assertEqual(self.api.writes, [
            ("/pulls/61/merge", "PUT", {"sha": HEAD, "merge_method": "squash"})])

    def test_unknown_mergeability_remains_fail_closed(self):
        self.api.pr["mergeable"] = None
        with patch.object(m.time, "sleep") as sleep:
            m.run(self.api)
        self.assertEqual(sleep.call_count, 3)
        self.assertFalse(self.api.writes)

    def test_unknown_then_conflict_does_not_merge(self):
        request = self.api.request
        reads = 0

        def delayed(path, method="GET", data=None):
            nonlocal reads
            result = request(path, method, data)
            if path == "/pulls/61" and method == "GET":
                reads += 1
                return {**result, "mergeable": None if reads == 1 else False}
            return result

        self.api.request = delayed
        with patch.object(m.time, "sleep"):
            m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_each_gate_must_pass(self):
        for workflow in m.GATES:
            for status, conclusion in (("completed", "failure"), ("completed", "skipped"),
                                       ("completed", "cancelled"), ("in_progress", None)):
                with self.subTest(workflow=workflow, conclusion=conclusion):
                    api = FakeAPI()
                    api.runs[workflow][0].update(status=status, conclusion=conclusion)
                    m.run(api)
                    self.assertFalse(api.writes)

    def test_missing_gate(self):
        self.api.runs["dependency-security-pr.yml"] = []
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_latest_run_overrides_prior_success(self):
        newer = deepcopy(RUN)
        newer.update(id=2, conclusion="failure")
        self.api.runs["pr-verification.yml"].append(newer)
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_stale_base_requests_rebase_once(self):
        self.api.base = "d" * 40
        m.run(self.api)
        self.assertEqual(self.api.writes[0][:2], ("/issues/61/comments", "POST"))
        body = self.api.writes[0][2]["body"]
        self.assertEqual(body, "@dependabot rebase")
        self.api.comments = [{"body": body, "author_association": "OWNER",
                              "created_at": "2026-12-18T05:00:00Z"}]
        self.api.writes.clear()
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_same_base_but_not_ancestor_requests_rebase(self):
        self.api.merge_base = "d" * 40
        m.run(self.api)
        self.assertEqual(self.api.writes[0][:2], ("/issues/61/comments", "POST"))

    def test_unprotected_master_blocks(self):
        self.api.protection["required_status_checks"]["strict"] = False
        with self.assertRaises(RuntimeError):
            m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_admin_bypass_and_wrong_check_app_block(self):
        for key in ("bypass", "app"):
            with self.subTest(key=key):
                api = FakeAPI()
                if key == "bypass":
                    api.protection["enforce_admins"]["enabled"] = False
                else:
                    api.protection["required_status_checks"]["checks"][0]["app_id"] = 1
                with self.assertRaises(RuntimeError):
                    m.run(api)
                self.assertFalse(api.writes)

    def test_human_draft_fork_and_conflict_do_not_merge(self):
        for change in ({"user": {"login": "human"}}, {"draft": True},
                       {"mergeable": False}, {"mergeable_state": "blocked"}):
            with self.subTest(change=change):
                api = FakeAPI()
                api.pr.update(change)
                m.run(api)
                self.assertFalse(api.writes)
        self.api.pr["head"]["repo"]["id"] = 456
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_unsigned_or_human_commits_and_unexpected_files_block(self):
        for change in ("unsigned", "human", "file"):
            with self.subTest(change=change):
                api = FakeAPI()
                if change == "unsigned":
                    api.commits[0]["commit"]["verification"]["verified"] = False
                elif change == "human":
                    api.commits[0]["author"] = {"login": "human"}
                else:
                    api.files.append({"filename": "scripts/unsafe.py", "status": "modified"})
                m.run(api)
                self.assertFalse(api.writes)

    def test_check_status_and_origin_must_pass(self):
        for change in ({"conclusion": "failure"}, {"app": {"id": 42}}):
            api = FakeAPI()
            api.checks[0].update(change)
            m.run(api)
            self.assertFalse(api.writes)

    def test_master_changes_between_read_and_merge(self):
        request = self.api.request
        reads = 0

        def changed(path, method="GET", data=None):
            nonlocal reads
            if path == "/branches/master":
                reads += 1
                if reads > 1:
                    self.api.base = "d" * 40
            return request(path, method, data)

        self.api.request = changed
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_merge_rejection_does_not_bypass_or_retry_unsafe(self):
        request = self.api.request

        def rejected(path, method="GET", data=None):
            if path.endswith("/merge"):
                self.api.writes.append((path, method, data))
                raise m.APIError(405, path)
            return request(path, method, data)

        self.api.request = rejected
        m.run(self.api)
        self.assertEqual(len(self.api.writes), 1)
        self.assertEqual(self.api.writes[0][2]["sha"], HEAD)

    def test_run_must_match_exact_pr_and_head(self):
        for field in ("number", "head"):
            api = FakeAPI()
            candidate = api.runs["pr-verification.yml"][0]["pull_requests"][0]
            if field == "number":
                candidate["number"] = 999
            else:
                candidate["head"]["sha"] = "d" * 40
            m.run(api)
            self.assertFalse(api.writes)


    def agent_api(self, prefix="codex/"):
        api = FakeAPI()
        api.pr["user"] = deepcopy(OWNER)
        api.pr["head"]["ref"] = prefix + "finished-change"
        # Development PRs have normal code/docs changes and need not be bot-signed.
        api.files = [{"filename": "app/src/main.js", "status": "modified"},
                     {"filename": "docs/adr/example.md", "status": "added"}]
        api.commits[0]["author"] = deepcopy(OWNER)
        api.commits[0]["commit"]["verification"]["verified"] = False
        return api

    def test_owner_agent_ready_pr_merges_for_both_prefixes(self):
        for prefix in ("codex/", "chatgpt/"):
            api = self.agent_api(prefix)
            m.run(api)
            self.assertEqual(api.writes, [
                ("/pulls/61/merge", "PUT", {"sha": HEAD, "merge_method": "squash"})])

    def test_agent_prefix_alone_is_not_authorization(self):
        for user in ({"login": "tometchy", "id": 42}, {"login": "outsider", "id": OWNER["id"]}):
            api = self.agent_api()
            api.pr["user"] = user
            m.run(api)
            self.assertFalse(api.writes)

    def test_owner_manual_branch_draft_and_fork_are_not_eligible(self):
        for change in ("manual", "draft", "fork", "other_base", "empty_prefix"):
            api = self.agent_api()
            if change == "manual":
                api.pr["head"]["ref"] = "feature/manual"
            elif change == "draft":
                api.pr["draft"] = True
            elif change == "fork":
                api.pr["head"]["repo"]["id"] = 456
            elif change == "other_base":
                api.pr["base"]["ref"] = "develop"
            else:
                api.pr["head"]["ref"] = "codex/"
            m.run(api)
            self.assertFalse(api.writes)

    def test_agent_must_pass_current_workflows_and_all_checks(self):
        for state in ("pending", "failed", "missing", "extra_failed", "conflict", "blocked"):
            api = self.agent_api()
            if state == "pending":
                api.runs["pr-verification.yml"][0]["status"] = "in_progress"
            elif state == "failed":
                api.runs["pr-verification.yml"][0]["conclusion"] = "failure"
            elif state == "missing":
                api.runs["dependency-security-pr.yml"] = []
            elif state == "extra_failed":
                api.checks.append({"name": "other", "status": "completed", "conclusion": "failure"})
            elif state == "conflict":
                api.pr["mergeable"] = False
            else:
                api.pr["mergeable_state"] = "blocked"
            m.run(api)
            self.assertFalse(api.writes)

    def test_agent_behind_requests_update_with_expected_head(self):
        api = self.agent_api()
        api.base = "d" * 40
        m.run(api)
        self.assertEqual(api.writes, [
            ("/pulls/61/update-branch", "PUT", {"expected_head_sha": HEAD})])

    def test_agent_stale_branch_conflict_or_running_ci_is_not_updated(self):
        for state in ("conflict", "draft", "pending"):
            api = self.agent_api()
            api.base = "d" * 40
            if state == "conflict":
                api.pr["mergeable"] = False
            elif state == "draft":
                api.pr["draft"] = True
            else:
                api.runs["pr-verification.yml"][0]["status"] = "in_progress"
            m.run(api)
            self.assertFalse(api.writes)

    def test_agent_returned_to_draft_before_merge_cannot_merge(self):
        api = self.agent_api()
        request = api.request
        reads = 0

        def changed(path, method="GET", data=None):
            nonlocal reads
            if path == "/pulls/61":
                reads += 1
                if reads > 1:
                    api.pr["draft"] = True
            return request(path, method, data)

        api.request = changed
        m.run(api)
        self.assertFalse(api.writes)

    def test_agent_stale_verification_without_branch_lag_is_not_merged(self):
        api = self.agent_api()
        for runs in api.runs.values():
            runs[0]["pull_requests"][0]["base"] = {**PR["base"], "sha": "d" * 40}
        m.run(api)
        self.assertFalse(api.writes)

    def test_agent_update_rejection_does_not_merge(self):
        api = self.agent_api()
        api.base = "d" * 40
        request = api.request

        def rejected(path, method="GET", data=None):
            if path.endswith("/update-branch"):
                api.writes.append((path, method, data))
                raise m.APIError(422, path)
            return request(path, method, data)

        api.request = rejected
        m.run(api)
        self.assertEqual(api.writes, [
            ("/pulls/61/update-branch", "PUT", {"expected_head_sha": HEAD})])


if __name__ == "__main__":
    unittest.main()
