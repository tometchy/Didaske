"""Require every existing master-push verification workflow for the exact SHA."""
import json
import os
import subprocess
import time

WORKFLOWS = ("verify.yml", "native.yml", "pages.yml", "mobile.yml",
             "postmarketos.yml", "release-check.yml", "web-performance.yml")

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", path], text=True))

def main():
    repo, sha = os.environ["GH_REPO"], os.environ["RELEASE_SHA"]
    deadline = time.monotonic() + 115 * 60
    while True:
        if api(f"repos/{repo}/branches/master")["commit"]["sha"] != sha:
            raise SystemExit("Superseded master revision; no release")
        pending = []
        version = None
        for workflow in WORKFLOWS:
            result = api(f"repos/{repo}/actions/workflows/{workflow}/runs?head_sha={sha}&event=push&branch=master&per_page=100")
            runs = [r for r in result["workflow_runs"] if r["head_sha"] == sha and r["event"] == "push" and r["head_branch"] == "master"]
            if not runs:
                pending.append(workflow)
                continue
            run = max(runs, key=lambda r: r["id"])
            if run["status"] != "completed":
                pending.append(workflow)
                continue
            if run["conclusion"] != "success":
                raise SystemExit(f"{workflow}: {run['conclusion']} ({run['html_url']}); retry after verification succeeds")
            if workflow == "verify.yml":
                version = run["run_number"]
        if not pending and version:
            with open(os.environ["GITHUB_OUTPUT"], "a") as out:
                print(f"version_code={version}", file=out)
            return
        if time.monotonic() >= deadline:
            raise SystemExit(f"Timed out waiting for {pending}")
        print(f"Waiting for {pending}", flush=True)
        time.sleep(60)

if __name__ == "__main__":
    main()
