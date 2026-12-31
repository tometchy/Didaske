#!/usr/bin/env python3
"""Retry only Didaske iOS jobs that never received a GitHub-hosted runner."""

import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

FAILED = {"cancelled", "failure", "startup_failure", "timed_out", "abandoned"}
PR_JOB = "mobile / mobile (ios, macos-26)"
MASTER_JOB = "mobile (ios, macos-26)"
BRANCH = "master"


class API:
    def __init__(self, repository, token):
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", repository):
            raise ValueError("Invalid repository")
        self.base = f"https://api.github.com/repos/{repository}"
        self.token = token

    def request(self, path, method="GET"):
        req = Request(self.base + path, method=method, headers={
            "Authorization": f"Bearer {self.token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        })
        with urlopen(req, timeout=30) as response:
            if method == "POST":
                if response.status != 201:
                    raise RuntimeError(f"Unexpected rerun response: HTTP {response.status}")
                return None
            return json.load(response)

    def list(self, path, key=None):
        """Paginate the API rather than silently ignoring additional PRs or jobs."""
        for page in range(1, 1001):
            separator = "&" if "?" in path else "?"
            data = self.request(f"{path}{separator}per_page=100&page={page}")
            items = data[key] if key else data
            if not isinstance(items, list):
                raise ValueError("Expected API list")
            yield from items
            if len(items) < 100:
                return
        raise RuntimeError("Pagination limit reached")


def timestamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def eligible_run(run, now):
    """No retries of running, successful, stale or exhausted workflow attempts."""
    try:
        return (run["status"] == "completed" and run["conclusion"] in FAILED
                and type(run["run_attempt"]) is int and 1 <= run["run_attempt"] <= 50
                and now - timedelta(days=30) < timestamp(run["created_at"]) <= now
                and timestamp(run["updated_at"]) <= now - timedelta(minutes=5))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False


def unstarted_ios(job, name, run_id):
    """Require positive evidence of an unassigned runner and zero executed steps.

    GitHub can populate started_at with the queue time even when no runner
    ever accepted the job. Do not treat this timestamp as proof of execution.
    Missing runner or step metadata is not evidence of an infrastructure error.
    """
    return (job.get("name") == name
            and job.get("run_id") == run_id
            and type(job.get("id")) is int and job["id"] > 0
            and job.get("status") == "completed"
            and job.get("conclusion") in FAILED
            and "runner_id" in job and job["runner_id"] in (0, None)
            and "runner_name" in job and job["runner_name"] in ("", None)
            and job.get("labels") == ["macos-26"]
            and job.get("steps") == [])


def pr_identity(pr):
    return (pr["number"], pr["head"]["sha"], pr["head"]["ref"],
            pr["head"]["repo"]["id"], pr["base"]["ref"], pr["base"]["repo"]["id"])


def run_for_pr(run, pr):
    """Never infer PR association from a branch name alone."""
    number, sha, ref, repo_id, base_ref, base_id = pr_identity(pr)
    return (run.get("event") == "pull_request" and run.get("head_sha") == sha
            and run.get("head_branch") == ref
            and (run.get("head_repository") or {}).get("id") == repo_id
            and any(p.get("number") == number
                    and p.get("head", {}).get("sha") == sha
                    and p.get("head", {}).get("repo", {}).get("id") == repo_id
                    and p.get("base", {}).get("ref") == base_ref
                    and p.get("base", {}).get("repo", {}).get("id") == base_id
                    for p in (run.get("pull_requests") or [])))


def newest(runs):
    # Include queued/in-progress/successful runs in the selection; do not
    # resurrect an older failure after a newer verification has been created.
    return max(runs, key=lambda r: (r["created_at"], r["id"]), default=None)


def latest_pr(api, pr):
    query = urlencode({"event": "pull_request", "head_sha": pr["head"]["sha"]})
    return newest(r for r in api.list(
        f"/actions/workflows/pr-verification.yml/runs?{query}", "workflow_runs")
        if run_for_pr(r, pr))


def latest_master(api, sha, event, repo_id):
    query = urlencode({"branch": BRANCH, "event": event, "head_sha": sha})
    return newest(r for r in api.list(
        f"/actions/workflows/mobile.yml/runs?{query}", "workflow_runs")
        if r.get("event") == event and r.get("head_sha") == sha
        and r.get("head_branch") == BRANCH
        and (r.get("head_repository") or {}).get("id") == repo_id)


def master_sha(api):
    return api.request(f"/branches/{BRANCH}")["commit"]["sha"]


def candidate(api, run, name):
    jobs = list(api.list(f"/actions/runs/{run['id']}/jobs?filter=latest", "jobs"))
    matching = [job for job in jobs if job.get("name") == name]
    if len(matching) == 1 and unstarted_ios(matching[0], name, run["id"]):
        return matching[0]
    return None


def retry(api, run, name, refresh, now, label):
    if not run or not eligible_run(run, now):
        return False
    job = candidate(api, run, name)
    if not job:
        return False
    # Re-read the current PR/master and latest workflow before sending a write.
    # An intervening push, merge, or manual rerun must not revive obsolete work.
    current = refresh()
    if (not current or current["id"] != run["id"]
            or current.get("run_attempt") != run["run_attempt"]
            or not eligible_run(current, now)):
        print(f"{label}: superseded or already restarting; skipped")
        return False
    current_job = candidate(api, current, name)
    if not current_job or current_job["id"] != job["id"]:
        return False
    detail = api.request(f"/actions/jobs/{job['id']}")
    if not unstarted_ios(detail, name, run["id"]):
        return False
    try:
        # Only the selected job; GitHub also reruns jobs depending on it,
        # such as the PR verification aggregate. Unrelated jobs are retained.
        api.request(f"/actions/jobs/{job['id']}/rerun", "POST")
    except HTTPError as exc:
        if exc.code in (409, 422):
            # A concurrent retry/expired job can be rejected by GitHub.
            print(f"{label}: job {job['id']} rerun rejected (HTTP {exc.code}); will re-evaluate next cycle")
            return False
        raise
    print(f"{label}: requested rerun of unassigned iOS job {job['id']} (run {run['id']}, attempt {run['run_attempt']})")
    return True


def reconcile(api, now):
    repo = api.request("")
    if repo.get("default_branch") != BRANCH:
        raise RuntimeError("Refusing to run outside the expected master repository")
    repo_id = repo["id"]
    retries = 0
    errors = 0

    def attempt(label, run, name, refresh):
        nonlocal retries, errors
        try:
            retries += retry(api, run(), name, refresh, now, label)
        except (HTTPError, URLError, TimeoutError, ValueError, KeyError, TypeError, RuntimeError) as exc:
            # One missing job/permission error must not prevent other candidates
            # from being inspected. Do not dump token-bearing requests.
            print(f"{label}: inspection/retry failed ({type(exc).__name__}"
                  f"{' HTTP ' + str(exc.code) if isinstance(exc, HTTPError) else ''})",
                  file=sys.stderr)
            errors += 1

    for pr in api.list(f"/pulls?state=open&base={BRANCH}"):
        if (pr.get("state") != "open" or pr.get("base", {}).get("ref") != BRANCH
                or (pr.get("base", {}).get("repo") or {}).get("id") != repo_id
                or not pr.get("head", {}).get("repo")):
            continue
        def refresh_pr(pr=pr):
            current = api.request(f"/pulls/{pr['number']}")
            if current.get("state") != "open" or pr_identity(current) != pr_identity(pr):
                return None
            return latest_pr(api, current)
        attempt(f"PR #{pr['number']}", lambda pr=pr: latest_pr(api, pr), PR_JOB, refresh_pr)

    sha = master_sha(api)
    for event in ("push", "workflow_dispatch"):
        def refresh_master(event=event):
            if master_sha(api) != sha:
                return None
            return latest_master(api, sha, event, repo_id)
        attempt(f"master {event}", lambda event=event: latest_master(api, sha, event, repo_id),
                MASTER_JOB, refresh_master)
    print(f"Finished: {retries} targeted rerun(s), {errors} inspection/retry error(s).")
    return errors


def main():
    if os.environ.get("GITHUB_REF") != f"refs/heads/{BRANCH}":
        raise RuntimeError("This workflow may only run from master")
    api = API(os.environ["GITHUB_REPOSITORY"], os.environ["GH_TOKEN"])
    return bool(reconcile(api, datetime.now(timezone.utc)))


if __name__ == "__main__":
    sys.exit(main())
