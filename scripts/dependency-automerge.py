#!/usr/bin/env python3
"""Reconcile trusted Dependabot updates without bypassing any merge gate."""
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

BOT = "dependabot[bot]"
BOT_ID = 49699333
ACTIONS_APP = 15368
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


def trusted_pr(pr, repo_id):
    return (
        pr.get("state") == "open" and pr.get("draft") is False
        and bot(pr.get("user"))
        and pr["base"]["ref"] == "master"
        and pr["base"]["repo"]["id"] == repo_id
        and (pr["head"].get("repo") or {}).get("id") == repo_id
        and pr["head"]["ref"].startswith("dependabot/")
    )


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


def run_status(runs, number, head, base, repo_id):
    """Only the newest run for this exact PR/head may establish a pass."""
    candidates = [
        r for r in runs
        if r.get("event") == "pull_request" and r.get("head_sha") == head
        and any(p["number"] == number and p["head"]["sha"] == head
                and p["head"]["repo"]["id"] == repo_id
                and p["base"]["repo"]["id"] == repo_id
                and p["base"]["ref"] == "master" for p in r.get("pull_requests", []))
    ]
    if not candidates:
        return "missing"
    latest = max(candidates, key=lambda r: (r["created_at"], r["id"]))
    if latest["status"] != "completed":
        return "pending"
    if not any(p["number"] == number and p["base"]["sha"] == base
               for p in latest["pull_requests"]):
        return "stale"
    return "success" if latest["conclusion"] == "success" else "failed"


def checks_pass(checks):
    return bool(checks) and all(
        c.get("status") == "completed" and c.get("conclusion") == "success"
        for c in checks
    ) and all(
        any(c["name"] == name and (c.get("app") or {}).get("id") == ACTIONS_APP
            for c in checks)
        for name in GATES.values()
    )


def master(api):
    return api.request("/branches/master")["commit"]["sha"]


def run(api):
    repo = api.request("")
    repo_id = repo["id"]
    if not strict_protection(api.request("/branches/master/protection")):
        raise RuntimeError("Configure strict master protection and both GitHub Actions checks; no merges attempted")
    base_info = api.request("/branches/master")["commit"]
    base = base_info["sha"]
    base_time = base_info["commit"]["committer"]["date"]
    stale = []
    waiting = False
    # Merge at most one PR per invocation; the new master invalidates other PRs.
    for entry in api.list("/pulls?state=open&base=master&sort=created&direction=asc"):
        if not bot(entry.get("user")):
            continue
        n = entry["number"]
        path = f"/pulls/{n}"
        pr = api.request(path)
        if not trusted_pr(pr, repo_id):
            continue
        head = pr["head"]["sha"]
        commits = api.list(path + "/commits")
        if not allowed_files(api.list(path + "/files")) or not trusted_commits(commits, head):
            print(f"#{n}: manual review (non-standard files or commits)")
            continue
        if pr.get("mergeable") is None:
            print(f"#{n}: mergeability not yet known")
            continue
        statuses = [
            run_status(
                api.list(f"/actions/workflows/{workflow}/runs?event=pull_request&head_sha={head}", "workflow_runs"),
                n, head, base, repo_id,
            )
            for workflow in GATES
        ]
        if "pending" in statuses:
            waiting = True
            print(f"#{n}: verification running")
            continue
        comparison = api.request(f"/compare/{base}...{head}?per_page=1")
        if comparison["merge_base_commit"]["sha"] != base or "stale" in statuses:
            stale.append((n, head, commits[-1]["commit"]["committer"]["date"]))
            print(f"#{n}: outdated verification or branch")
            continue
        if pr.get("mergeable") is not True:
            print(f"#{n}: unresolved conflict")
            continue
        if statuses != ["success"] * len(GATES):
            print(f"#{n}: verification missing or failed: {statuses}")
            continue
        if not checks_pass(api.list(f"/commits/{head}/check-runs?filter=latest", "check_runs")):
            print(f"#{n}: current checks not all successful")
            continue
        # The protection rule also closes the race between these reads and the merge.
        fresh = api.request(path)
        if (not trusted_pr(fresh, repo_id) or fresh["head"]["sha"] != head
                or fresh.get("mergeable_state") != "clean"
                or master(api) != base
                or not strict_protection(api.request("/branches/master/protection"))):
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

    # Ask Dependabot, rather than modifying its branch as a different actor.
    # Avoid a rebase storm while another candidate is still verifying.
    if not waiting and master(api) == base:
        for n, head, head_time in stale:
            path = f"/pulls/{n}"
            fresh = api.request(path)
            if not trusted_pr(fresh, repo_id) or fresh["head"]["sha"] != head:
                continue
            comments = api.list(f"/issues/{n}/comments")
            # Send the documented command verbatim. Existing commands newer than
            # both commits are sufficient; avoid repeated requests for this pair.
            if any(c.get("body", "").strip() == "@dependabot rebase"
                   and c.get("created_at", "") >= max(base_time, head_time)
                   and c.get("author_association") in ("OWNER", "MEMBER", "COLLABORATOR")
                   for c in comments):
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
