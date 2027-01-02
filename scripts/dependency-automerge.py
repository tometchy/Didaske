#!/usr/bin/env python3
"""Reconcile trusted Dependabot and owner-agent PRs without bypassing merge gates."""
from datetime import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BOT = "dependabot[bot]"
BOT_ID = 49699333
ACTIONS_APP = 15368
# Explicitly reviewed report-only checks. Never exempt an unknown app or CI job.
OPTIONAL_SKIPS = {("CodeRabbit", 347564)}  # coderabbitai GitHub App
AGENT_PREFIXES = ("codex/", "chatgpt/")
OPT_IN = "/automerge"
OPT_OUT = "/no-automerge"
REBASE_RETRY_SECONDS = 2 * 60 * 60
MAX_REBASE_REQUESTS = 2
GATES = {
    "pr-verification.yml": "PR verification complete",
    "dependency-security-pr.yml": "Check newly introduced vulnerable dependencies / osv-scan",
}
MANIFESTS = {
    "app/package.json", "app/package-lock.json",
    "app/src-tauri/Cargo.toml", "app/src-tauri/Cargo.lock",
}


class APIError(RuntimeError):
    def __init__(self, status, path):
        super().__init__(f"GitHub API {status}: {path}")
        self.status = status


class GitHub:
    def __init__(self, repo, token):
        if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
            raise ValueError("Invalid repository")
        self.prefix = "https://api.github.com/repos/" + repo
        self.token = token

    def request(self, path, method="GET", data=None):
        req = urllib.request.Request(
            self.prefix + path, method=method,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Authorization": "Bearer " + self.token,
                     "Accept": "application/vnd.github+json",
                     "X-GitHub-Api-Version": "2022-11-28",
                     "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            # Do not log request headers, response bodies, or untrusted PR text.
            raise APIError(error.code, path) from None

    def list(self, path, key=None):
        items = []
        sep = "&" if "?" in path else "?"
        for page in range(1, 101):
            result = self.request(f"{path}{sep}per_page=100&page={page}")
            chunk = result[key] if key else result
            items.extend(chunk)
            if len(chunk) < 100:
                return items
        raise RuntimeError("Pagination limit exceeded; refuse to act")


def bot(user):
    return user and user.get("login") == BOT and user.get("id") == BOT_ID


def owner_opt_in(comments, owner):
    """Only the repository owner's latest exact command can opt in a manual branch."""
    commands = [
        c for c in comments
        if c.get("body", "").strip() in (OPT_IN, OPT_OUT)
        and (c.get("user") or {}).get("id") == owner["id"]
        and (c.get("user") or {}).get("login") == owner["login"]
        and c.get("author_association") == "OWNER"
    ]
    latest = max(commands, key=lambda c: (c["created_at"], c["id"]), default=None)
    return latest is not None and latest["body"].strip() == OPT_IN


def pr_kind(pr, repo_id, owner, api):
    """Only trusted, same-repository ready PRs targeting master are eligible."""
    if not (
        pr.get("state") == "open" and pr.get("draft") is False
        and pr["base"]["ref"] == "master"
        and pr["base"]["repo"]["id"] == repo_id
        and (pr["head"].get("repo") or {}).get("id") == repo_id
    ):
        return None
    branch = pr["head"]["ref"]
    user = pr.get("user") or {}
    if bot(user) and branch.startswith("dependabot/"):
        return "dependency"
    # ChatGPT/Codex opens PRs under the repository owner's account. Prefixes
    # are an implicit opt-in; other branches require a verified owner command.
    # Re-read that command at every eligibility check, including before writes.
    if not (owner.get("type") == "User" and owner.get("id") is not None
            and user.get("id") == owner["id"] and user.get("login") == owner.get("login")
            and branch and branch != "master"):
        return None
    if any(branch.startswith(prefix) and len(branch) > len(prefix)
           for prefix in AGENT_PREFIXES):
        return "agent"
    if owner_opt_in(api.list(f"/issues/{pr['number']}/comments"), owner):
        return "agent"
    return None


def allowed_files(files):
    return bool(files) and all(
        f.get("status") == "modified" and (
            f["filename"] in MANIFESTS
            or re.fullmatch(r"\.github/workflows/[^/]+\.ya?ml", f["filename"])
        ) for f in files
    )


def trusted_commits(commits, head):
    return bool(commits) and commits[-1]["sha"] == head and all(
        bot(c.get("author")) and c["commit"]["verification"].get("verified") is True
        for c in commits
    )


def strict_protection(protection):
    status = protection.get("required_status_checks") or {}
    checks = {(c.get("context"), c.get("app_id")) for c in status.get("checks", [])}
    return (
        status.get("strict") is True
        and protection.get("enforce_admins", {}).get("enabled") is True
        and all((name, ACTIONS_APP) in checks for name in GATES.values())
    )


def latest_pr_run(runs, number, head, repo_id):
    """Only the newest run for this exact PR/head may establish a pass."""
    candidates = [
        r for r in runs
        if r.get("event") == "pull_request" and r.get("head_sha") == head
        and any(p["number"] == number and p["head"]["sha"] == head
                and p["head"]["repo"]["id"] == repo_id
                and p["base"]["repo"]["id"] == repo_id
                and p["base"]["ref"] == "master" for p in r.get("pull_requests", []))
    ]
    return max(candidates, key=lambda r: (r["created_at"], r["id"]), default=None)


def run_status(latest, number, base):
    if latest is None:
        return "missing"
    if latest["status"] != "completed":
        return "pending"
    if not any(p["number"] == number and p["base"]["sha"] == base
               for p in latest["pull_requests"]):
        return "stale"
    return "success" if latest["conclusion"] == "success" else "failed"


def checks_pass(checks, protection):
    status = protection.get("required_status_checks") or {}
    required_names = set(GATES.values()) | set(status.get("contexts") or ())
    required_names.update(c["context"] for c in status.get("checks") or ())

    def acceptable(c):
        if c.get("status") != "completed":
            return False
        if c.get("conclusion") == "success":
            return True
        # A completed neutral optional report is non-blocking, not a pass.
        # Required contexts and both independent workflow gates must succeed.
        if c.get("name") in required_names:
            return False
        return (
            c.get("conclusion") == "neutral"
            or (c.get("conclusion") == "skipped"
                and (c.get("name"), (c.get("app") or {}).get("id")) in OPTIONAL_SKIPS)
        )

    return bool(checks) and all(acceptable(c) for c in checks) and all(
        any(c["name"] == name and (c.get("app") or {}).get("id") == ACTIONS_APP
            and c.get("status") == "completed" and c.get("conclusion") == "success"
            for c in checks)
        for name in GATES.values()
    )


def workflows_succeeded(runs):
    """Old-base successes rank rebase candidates, never authorize a merge."""
    return all(r is not None and r.get("status") == "completed"
               and r.get("conclusion") == "success" for r in runs)


def rebase_request_state(comments, base_time, head_time):
    """Bound retries for an unchanged base/head; a new commit resets the budget."""
    commands = [
        c["created_at"] for c in comments
        if c.get("body", "").strip() == "@dependabot rebase"
        and c.get("created_at", "") >= max(base_time, head_time)
        and c.get("author_association") in ("OWNER", "MEMBER", "COLLABORATOR")
    ]
    if not commands:
        return "request"
    elapsed = time.time() - datetime.fromisoformat(max(commands)).timestamp()
    if elapsed < REBASE_RETRY_SECONDS:
        return "waiting"
    if len(commands) >= MAX_REBASE_REQUESTS:
        return "exhausted"
    return "request"


def master(api):
    return api.request("/branches/master")["commit"]["sha"]


def get_pr(api, path):
    """GitHub calculates mergeability asynchronously on the first PR read."""
    pr = api.request(path)
    for delay in (1, 2, 4):
        if pr.get("mergeable") is not None:
            break
        time.sleep(delay)
        pr = api.request(path)
    return pr


def run(api):
    repo = api.request("")
    repo_id = repo["id"]
    owner = repo["owner"]
    protection = api.request("/branches/master/protection")
    if not strict_protection(protection):
        raise RuntimeError("Configure strict master protection and both GitHub Actions checks; no merges attempted")
    base_info = api.request("/branches/master")["commit"]
    base = base_info["sha"]
    base_time = base_info["commit"]["committer"]["date"]
    stale = []
    waiting = False
    # Merge at most one PR per invocation; the new master invalidates other PRs.
    for entry in api.list("/pulls?state=open&base=master&sort=created&direction=asc"):
        if not pr_kind(entry, repo_id, owner, api):
            continue
        n = entry["number"]
        path = f"/pulls/{n}"
        pr = get_pr(api, path)
        kind = pr_kind(pr, repo_id, owner, api)
        if not kind:
            continue
        head = pr["head"]["sha"]
        head_time = None
        if kind == "dependency":
            commits = api.list(path + "/commits")
            if not allowed_files(api.list(path + "/files")) or not trusted_commits(commits, head):
                print(f"#{n}: manual review (non-standard files or commits)")
                continue
            head_time = commits[-1]["commit"]["committer"]["date"]
        if pr.get("mergeable") is None:
            print(f"#{n}: mergeability not yet known")
            continue
        latest_runs = [
            latest_pr_run(
                api.list(f"/actions/workflows/{workflow}/runs?event=pull_request&head_sha={head}", "workflow_runs"),
                n, head, repo_id,
            )
            for workflow in GATES
        ]
        statuses = [run_status(latest, n, base) for latest in latest_runs]
        if "pending" in statuses:
            waiting = True
            print(f"#{n}: verification running")
            continue
        comparison = api.request(f"/compare/{base}...{head}?per_page=1")
        behind = comparison["merge_base_commit"]["sha"] != base
        if behind or "stale" in statuses:
            if kind == "dependency" or (behind and pr.get("mergeable") is True):
                # Older successful checks are only a priority signal. Both
                # workflows must still pass against the actual master to merge.
                old_green = (workflows_succeeded(latest_runs)
                             and checks_pass(api.list(
                                 f"/commits/{head}/check-runs?filter=latest", "check_runs"), protection))
                stale.append((old_green, n, head, kind, head_time))
            print(f"#{n}: outdated verification or branch")
            continue
        if pr.get("mergeable") is not True:
            print(f"#{n}: unresolved conflict")
            continue
        if statuses != ["success"] * len(GATES):
            print(f"#{n}: verification missing or failed: {statuses}")
            continue
        checks = api.list(f"/commits/{head}/check-runs?filter=latest", "check_runs")
        if not checks_pass(checks, protection):
            print(f"#{n}: current checks not all successful")
            continue
        # The protection rule also closes the race between these reads and the merge.
        fresh = get_pr(api, path)
        fresh_protection = api.request("/branches/master/protection")
        if (pr_kind(fresh, repo_id, owner, api) != kind or fresh["head"]["sha"] != head
                or fresh.get("mergeable_state") != "clean"
                or master(api) != base
                or not strict_protection(fresh_protection)
                or not checks_pass(checks, fresh_protection)):
            print(f"#{n}: changed or blocked by repository policy")
            continue
        try:
            result = api.request(path + "/merge", "PUT", {"sha": head, "merge_method": "squash"})
        except APIError as error:
            if error.status in (405, 409):
                print(f"#{n}: merge blocked by GitHub; retry on next reconciliation")
                return
            raise
        if not result.get("merged"):
            raise RuntimeError(f"#{n}: GitHub did not confirm merge")
        print(f"#{n}: merged {result['sha']}; normal master push workflows will run")
        return

    # Update ready agent branches; let Dependabot update its own branches.
    # A previously green stale branch must not starve behind unrelated CI.
    # Keep one write per sweep and defer lower-priority (red/missing) candidates
    # while eligible PR verification is running. Own pending CI is still skipped above.
    if master(api) == base:
        # Stable sort keeps creation order within each priority class.
        for old_green, n, head, kind, head_time in sorted(stale, key=lambda item: not item[0]):
            if waiting and not old_green:
                print(f"#{n}: deferring non-green branch update while another candidate verifies")
                continue
            path = f"/pulls/{n}"
            fresh = get_pr(api, path)
            if (pr_kind(fresh, repo_id, owner, api) != kind or fresh["head"]["sha"] != head
                    or master(api) != base):
                continue
            if kind == "agent":
                # GitHub merges master into the ready PR branch without rewriting history.
                # expected_head_sha prevents overriding a concurrently changed branch.
                if fresh.get("mergeable") is not True:
                    print(f"#{n}: unresolved conflict or unknown mergeability")
                    continue
                try:
                    api.request(path + "/update-branch", "PUT", {"expected_head_sha": head})
                except APIError as error:
                    if error.status in (405, 409, 422):
                        print(f"#{n}: branch update blocked by GitHub; manual review if persistent")
                        continue
                    raise
                print(f"#{n}: requested branch update; wait for fresh CI")
                return
            comments = api.list(f"/issues/{n}/comments")
            # Send the documented command verbatim. Wait for the bot, then
            # permit one bounded retry if it has not changed either commit.
            request_state = rebase_request_state(comments, base_time, head_time)
            if request_state == "waiting":
                print(f"#{n}: awaiting Dependabot rebase response")
                continue
            if request_state == "exhausted":
                print(f"#{n}: Dependabot rebase requests exhausted; manual review")
                continue
            api.request(f"/issues/{n}/comments", "POST", {"body": "@dependabot rebase"})
            print(f"#{n}: requested Dependabot rebase; wait for fresh CI")
            return


def main():
    token = os.environ.get("DEPENDENCY_AUTOMERGE_TOKEN")
    if not token:
        sys.exit("Missing DEPENDENCY_AUTOMERGE_TOKEN; automatic merges are disabled.")
    run(GitHub(os.environ["GITHUB_REPOSITORY"], token))


if __name__ == "__main__":
    main()
