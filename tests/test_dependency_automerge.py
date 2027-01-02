import importlib.util
import pathlib
import unittest
from copy import deepcopy
from datetime import datetime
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

# Exact report-only check identity observed on PR #128.
CODERABBIT_SKIP = {"name": "CodeRabbit", "status": "completed", "conclusion": "skipped",
                   "app": {"id": 347564, "slug": "coderabbitai"}}
# Exact report identity from PR #140.
SOCKET_NEUTRAL = {"name": "Socket Security: Pull Request Alerts", "status": "completed",
                  "conclusion": "neutral", "app": {"id": 156372}}


def owner_command(body="/automerge", number=1, **change):
    return {"body": body, "id": number, "created_at": "2027-01-02T06:00:00Z",
            "user": deepcopy(OWNER), "author_association": "OWNER", **change}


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
                                       ("completed", "cancelled"), ("completed", "neutral"), ("in_progress", None)):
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
        with patch.object(m.time, "time", return_value=datetime.fromisoformat(
                "2026-12-18T05:10:00Z").timestamp()):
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

    def test_optional_coderabbit_skip_does_not_block_merge(self):
        for api in (FakeAPI(), self.agent_api()):
            with self.subTest(branch=api.pr["head"]["ref"]):
                api.checks.append(deepcopy(CODERABBIT_SKIP))
                m.run(api)
                self.assertEqual(api.writes, [
                    ("/pulls/61/merge", "PUT", {"sha": HEAD, "merge_method": "squash"})])

    def test_required_check_skip_still_blocks_even_with_optional_skip(self):
        for gate in range(len(CHECKS)):
            with self.subTest(gate=gate):
                api = FakeAPI()
                api.checks[gate]["conclusion"] = "skipped"
                api.checks.append(deepcopy(CODERABBIT_SKIP))
                m.run(api)
                self.assertFalse(api.writes)

    def test_optional_skip_never_applies_to_a_protected_context(self):
        for field in ("checks", "contexts"):
            with self.subTest(field=field):
                api = self.agent_api()
                api.checks.append(deepcopy(CODERABBIT_SKIP))
                required = api.protection["required_status_checks"]
                if field == "checks":
                    required["checks"].append({"context": "CodeRabbit", "app_id": 347564})
                else:
                    required["contexts"] = ["CodeRabbit"]
                m.run(api)
                self.assertFalse(api.writes)

    def test_protection_change_before_merge_rechecks_optional_skip(self):
        api = self.agent_api()
        api.checks.append(deepcopy(CODERABBIT_SKIP))
        request = api.request
        reads = 0

        def changed(path, method="GET", data=None):
            nonlocal reads
            result = request(path, method, data)
            if path == "/branches/master/protection":
                reads += 1
                if reads > 1:
                    result = deepcopy(result)
                    result["required_status_checks"]["checks"].append(
                        {"context": "CodeRabbit", "app_id": 347564})
            return result

        api.request = changed
        m.run(api)
        self.assertEqual(reads, 2)
        self.assertFalse(api.writes)

    def test_unknown_or_mismatched_skipped_checks_are_blocked(self):
        for change in ({"name": "Other"}, {"app": {"id": m.ACTIONS_APP}},
                       {"app": None}, {"name": "OSV Scanner"}):
            with self.subTest(change=change):
                api = self.agent_api()
                api.checks.append({**CODERABBIT_SKIP, **change})
                m.run(api)
                self.assertFalse(api.writes)

    def test_coderabbit_non_skip_unsuccessful_states_still_block(self):
        for status, conclusion in (
            ("completed", "failure"), ("completed", "cancelled"),
            ("completed", "timed_out"),
            ("completed", "action_required"), ("in_progress", None),
            ("queued", None), ("in_progress", "skipped"),
        ):
            with self.subTest(status=status, conclusion=conclusion):
                api = self.agent_api()
                api.checks.append({**CODERABBIT_SKIP, "status": status, "conclusion": conclusion})
                m.run(api)
                self.assertFalse(api.writes)

    def test_completed_optional_neutral_does_not_block_merge(self):
        for api in (FakeAPI(), self.agent_api()):
            with self.subTest(branch=api.pr["head"]["ref"]):
                api.checks.extend([deepcopy(SOCKET_NEUTRAL), deepcopy(CODERABBIT_SKIP),
                                   {"name": "Another advisory report", "status": "completed",
                                    "conclusion": "neutral", "app": {"id": 123}}])
                m.run(api)
                self.assertEqual(api.writes, [
                    ("/pulls/61/merge", "PUT", {"sha": HEAD, "merge_method": "squash"})])

    def test_required_and_pending_neutral_checks_still_block(self):
        for field in ("checks", "contexts", "core", "pending", "missing_gate"):
            with self.subTest(field=field):
                api = self.agent_api()
                api.checks.append(deepcopy(SOCKET_NEUTRAL))
                if field == "checks":
                    api.protection["required_status_checks"]["checks"].append(
                        {"context": SOCKET_NEUTRAL["name"], "app_id": 156372})
                elif field == "contexts":
                    api.protection["required_status_checks"]["contexts"] = [SOCKET_NEUTRAL["name"]]
                elif field == "core":
                    api.checks[0]["conclusion"] = "neutral"
                elif field == "pending":
                    api.checks[-1]["status"] = "in_progress"
                else:
                    api.checks.pop(0)
                m.run(api)
                self.assertFalse(api.writes)

    def test_protection_change_before_merge_rechecks_neutral(self):
        api = self.agent_api()
        api.checks.append(deepcopy(SOCKET_NEUTRAL))
        request = api.request
        reads = 0

        def changed(path, method="GET", data=None):
            nonlocal reads
            result = request(path, method, data)
            if path == "/branches/master/protection":
                reads += 1
                if reads > 1:
                    result = deepcopy(result)
                    result["required_status_checks"]["checks"].append(
                        {"context": SOCKET_NEUTRAL["name"], "app_id": 156372})
            return result

        api.request = changed
        m.run(api)
        self.assertEqual(reads, 2)
        self.assertFalse(api.writes)

    def test_optional_skip_cannot_substitute_for_a_missing_gate(self):
        api = self.agent_api()
        api.checks.pop()
        api.checks.append(deepcopy(CODERABBIT_SKIP))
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

    def test_owner_opt_in_allows_alternate_branch_with_neutral_report(self):
        api = self.agent_api("fix/")
        api.comments = [owner_command()]
        api.checks.extend([deepcopy(CODERABBIT_SKIP), deepcopy(SOCKET_NEUTRAL)])
        m.run(api)
        self.assertEqual(api.writes, [
            ("/pulls/61/merge", "PUT", {"sha": HEAD, "merge_method": "squash"})])

    def test_owner_opt_in_rejects_untrusted_commands_and_unsafe_prs(self):
        for change in ("different_id", "different_login", "not_owner", "quoted",
                       "additional_text", "fork", "draft", "other_base", "other_author"):
            with self.subTest(change=change):
                api = self.agent_api("fix/")
                command = owner_command()
                if change == "different_id":
                    command["user"]["id"] = 42
                elif change == "different_login":
                    command["user"]["login"] = "other"
                elif change == "not_owner":
                    command["author_association"] = "COLLABORATOR"
                elif change == "quoted":
                    command["body"] = "> /automerge"
                elif change == "additional_text":
                    command["body"] = "/automerge please"
                elif change == "fork":
                    api.pr["head"]["repo"]["id"] = 456
                elif change == "draft":
                    api.pr["draft"] = True
                elif change == "other_base":
                    api.pr["base"]["ref"] = "develop"
                else:
                    api.pr["user"] = {"id": 42, "login": "other"}
                api.comments = [command]
                m.run(api)
                self.assertFalse(api.writes)

    def test_latest_owner_command_controls_alternate_branch(self):
        api = self.agent_api("feature/")
        api.comments = [owner_command("/no-automerge", 2), owner_command(number=1)]
        m.run(api)
        self.assertFalse(api.writes)
        api.comments.append(owner_command(number=3))
        m.run(api)
        self.assertEqual(len(api.writes), 1)

    def test_owner_revocation_is_rechecked_before_merge_or_update(self):
        for stale in (False, True):
            with self.subTest(stale=stale):
                api = self.agent_api("feature/")
                if stale:
                    api.base = "d" * 40
                api.comments = [owner_command()]
                original = api.list
                reads = 0

                def revoked(path, key=None):
                    nonlocal reads
                    result = original(path, key)
                    if path == "/issues/61/comments":
                        reads += 1
                        if reads >= 3:
                            return result + [owner_command("/no-automerge", 2)]
                    return result

                api.list = revoked
                m.run(api)
                self.assertEqual(reads, 3)
                self.assertFalse(api.writes)

    def test_owner_opt_in_keeps_required_gates_and_exact_head_update(self):
        api = self.agent_api("fix/")
        api.comments = [owner_command()]
        api.runs["dependency-security-pr.yml"][0]["conclusion"] = "failure"
        m.run(api)
        self.assertFalse(api.writes)
        api.runs["dependency-security-pr.yml"][0]["conclusion"] = "success"
        api.base = "d" * 40
        m.run(api)
        self.assertEqual(api.writes, [
            ("/pulls/61/update-branch", "PUT", {"expected_head_sha": HEAD})])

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


class RebaseQueueAPI:
    """Two independent PR histories against a single advanced master."""
    def __init__(self):
        self.candidates = {}
        for number, head in ((61, HEAD), (62, "e" * 40)):
            api = FakeAPI()
            api.base = "d" * 40
            api.pr["number"] = number
            api.pr["head"]["sha"] = head
            api.commits[0]["sha"] = head
            for runs in api.runs.values():
                runs[0]["head_sha"] = head
                runs[0]["pull_requests"][0] = {
                    "number": number, "head": deepcopy(api.pr["head"]),
                    "base": deepcopy(api.pr["base"]),
                }
            self.candidates[number] = api
        self.writes = []

    def request(self, path, method="GET", data=None):
        if method != "GET":
            self.writes.append((path, method, data))
            return {"merged": True, "sha": "c" * 40}
        if path.startswith("/pulls/"):
            return self.candidates[int(path.split("/")[2])].pr
        if path.startswith("/compare/"):
            head = path.split("...")[1].split("?")[0]
            return self.by_head(head).request(path)
        return self.candidates[61].request(path)

    def by_head(self, head):
        return next(api for api in self.candidates.values() if api.pr["head"]["sha"] == head)

    def list(self, path, key=None):
        if path.startswith("/pulls?"):
            return [api.pr for api in self.candidates.values()]
        if path.startswith("/actions/workflows/"):
            return self.by_head(path.split("head_sha=")[1]).list(path, key)
        if path.startswith("/commits/"):
            return self.by_head(path.split("/")[2]).list(path, key)
        number = int(path.split("/")[2])
        if path.endswith("/comments"):
            return self.candidates[number].comments
        # FakeAPI does not depend on the PR number for file/commit lists.
        return self.candidates[number].list(path, key)


class RebaseQueueTests(unittest.TestCase):
    def setUp(self):
        self.api = RebaseQueueAPI()
        self.older = self.api.candidates[61]
        self.newer = self.api.candidates[62]

    def test_previously_green_stale_pr_jumps_older_failed_pr(self):
        self.older.runs["pr-verification.yml"][0]["conclusion"] = "failure"
        m.run(self.api)
        self.assertEqual(self.api.writes, [
            ("/issues/62/comments", "POST", {"body": "@dependabot rebase"})])

    def test_optional_report_skip_preserves_green_rebase_priority(self):
        self.older.runs["pr-verification.yml"][0]["conclusion"] = "failure"
        self.newer.checks.append(deepcopy(CODERABBIT_SKIP))
        m.run(self.api)
        self.assertEqual(self.api.writes, [
            ("/issues/62/comments", "POST", {"body": "@dependabot rebase"})])

    def test_latest_red_run_and_missing_workflow_do_not_have_priority(self):
        for state in ("red", "missing", "extra_failed"):
            with self.subTest(state=state):
                api = RebaseQueueAPI()
                candidate = api.candidates[61]
                if state == "red":
                    latest = deepcopy(candidate.runs["pr-verification.yml"][0])
                    latest.update(id=2, conclusion="failure")
                    candidate.runs["pr-verification.yml"].append(latest)
                elif state == "missing":
                    candidate.runs["dependency-security-pr.yml"] = []
                else:
                    candidate.checks.append({"name": "other", "status": "completed", "conclusion": "failure"})
                m.run(api)
                self.assertEqual(api.writes[0][0], "/issues/62/comments")

    def test_original_order_within_priority_class(self):
        m.run(self.api)
        self.assertEqual(self.api.writes[0][0], "/issues/61/comments")
        self.assertEqual(len(self.api.writes), 1)

    def test_current_verified_merge_precedes_old_green_rebase(self):
        self.newer.merge_base = self.newer.base
        for runs in self.newer.runs.values():
            runs[0]["pull_requests"][0]["base"]["sha"] = self.newer.base
        m.run(self.api)
        self.assertEqual(self.api.writes, [
            ("/pulls/62/merge", "PUT", {"sha": "e" * 40, "merge_method": "squash"})])

    def test_pending_candidate_defers_non_green_rebases(self):
        self.older.runs["pr-verification.yml"][0]["status"] = "in_progress"
        self.newer.runs["pr-verification.yml"][0]["conclusion"] = "failure"
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_pending_candidate_does_not_block_previously_green_dependency(self):
        self.older.runs["pr-verification.yml"][0]["status"] = "in_progress"
        m.run(self.api)
        self.assertEqual(self.api.writes, [
            ("/issues/62/comments", "POST", {"body": "@dependabot rebase"})])

    def test_pending_dependency_does_not_block_previously_green_agent(self):
        self.older.runs["pr-verification.yml"][0]["status"] = "in_progress"
        self.newer.pr["user"] = deepcopy(OWNER)
        self.newer.pr["head"]["ref"] = "codex/finished-change"
        m.run(self.api)
        self.assertEqual(self.api.writes, [
            ("/pulls/62/update-branch", "PUT", {"expected_head_sha": "e" * 40})])

    def test_pending_dependency_does_not_allow_failed_agent_update(self):
        self.older.runs["pr-verification.yml"][0]["status"] = "in_progress"
        self.newer.pr["user"] = deepcopy(OWNER)
        self.newer.pr["head"]["ref"] = "codex/finished-change"
        self.newer.checks[0]["conclusion"] = "failure"
        m.run(self.api)
        self.assertFalse(self.api.writes)

    def test_exhausted_green_candidate_does_not_block_next_pr(self):
        self.older.comments = [
            {"body": "@dependabot rebase", "author_association": "OWNER", "created_at": stamp}
            for stamp in ("2026-12-18T05:00:00Z", "2026-12-18T07:00:00Z")
        ]
        with patch.object(m.time, "time", return_value=datetime.fromisoformat(
                "2026-12-18T10:00:00Z").timestamp()):
            m.run(self.api)
        self.assertEqual(self.api.writes[0][0], "/issues/62/comments")


class RebaseRequestTests(unittest.TestCase):
    BASE_TIME = "2026-12-18T04:22:00Z"
    HEAD_TIME = "2026-12-18T04:22:24Z"

    def state(self, stamps, now, association="OWNER", head_time=None):
        comments = [{"body": "@dependabot rebase", "author_association": association,
                     "created_at": stamp} for stamp in stamps]
        with patch.object(m.time, "time", return_value=datetime.fromisoformat(now).timestamp()):
            return m.rebase_request_state(comments, self.BASE_TIME, head_time or self.HEAD_TIME)

    def test_no_command_or_untrusted_comment_requests_rebase(self):
        self.assertEqual(self.state([], "2026-12-18T06:00:00Z"), "request")
        self.assertEqual(self.state(["2026-12-18T05:00:00Z"], "2026-12-18T06:00:00Z",
                                    association="NONE"), "request")

    def test_cooldown_then_single_retry_then_exhaustion(self):
        first = ["2026-12-18T05:00:00Z"]
        two = first + ["2026-12-18T07:00:00Z"]
        self.assertEqual(self.state(first, "2026-12-18T06:59:59Z"), "waiting")
        self.assertEqual(self.state(first, "2026-12-18T07:00:00Z"), "request")
        self.assertEqual(self.state(two, "2026-12-18T08:59:59Z"), "waiting")
        self.assertEqual(self.state(two, "2026-12-18T09:00:00Z"), "exhausted")

    def test_new_head_resets_request_budget(self):
        self.assertEqual(self.state(["2026-12-18T05:00:00Z", "2026-12-18T07:00:00Z"],
                                    "2026-12-18T09:00:00Z",
                                    head_time="2026-12-18T07:01:00Z"), "request")

    def test_new_base_resets_request_budget(self):
        self.BASE_TIME = "2026-12-18T07:01:00Z"
        self.assertEqual(self.state(["2026-12-18T05:00:00Z", "2026-12-18T07:00:00Z"],
                                    "2026-12-18T09:00:00Z"), "request")

    def test_unchanged_head_is_retried_with_exact_bot_command(self):
        api = FakeAPI()
        api.base = "d" * 40
        api.comments = [{"body": "@dependabot rebase", "author_association": "OWNER",
                         "created_at": "2026-12-18T05:00:00Z"}]
        with patch.object(m.time, "time", return_value=datetime.fromisoformat(
                "2026-12-18T07:00:00Z").timestamp()):
            m.run(api)
        self.assertEqual(api.writes, [("/issues/61/comments", "POST", {"body": "@dependabot rebase"})])


class CoordinationScheduleTests(unittest.TestCase):
    def test_coordination_sweeps_are_staggered_and_at_most_fifteen_minutes_apart(self):
        root = pathlib.Path(__file__).resolve().parents[1] / ".github/workflows"
        schedules = []
        for file in ("dependency-automerge.yml", "retry-unstarted-ios.yml"):
            with self.subTest(workflow=file):
                cron_lines = [line.strip() for line in (root / file).read_text().splitlines()
                              if line.strip().startswith("- cron:")]
                self.assertEqual(len(cron_lines), 1)
                minute_field, *rest = cron_lines[0].split(":", 1)[1].strip().strip("'\"").split()
                self.assertEqual(rest, ["*", "*", "*", "*"])
                minutes = sorted({int(x) for x in minute_field.split(",")})
                self.assertTrue(all(0 <= minute <= 59 for minute in minutes))
                gaps = [b - a for a, b in zip(minutes, minutes[1:] + [minutes[0] + 60])]
                self.assertGreaterEqual(min(gaps), 5)
                self.assertLessEqual(max(gaps), 15)
                schedules.append(set(minutes))
        self.assertFalse(schedules[0] & schedules[1])


if __name__ == "__main__":
    unittest.main()
