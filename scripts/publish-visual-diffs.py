#!/usr/bin/env python3
"""Archive original failed Playwright comparisons and refresh a PR's visual evidence.

Run from a trusted checkout: python3 scripts/publish-visual-diffs.py --repo OWNER/REPO --run RUN_ID
Requires an authenticated gh CLI with actions:read, contents:write, pull-requests:write.
No product code, baseline, test tolerance or PR branch is modified. No AI is used.
"""

import argparse
import base64
import hashlib
import io
import json
import re
import subprocess
import urllib.parse
import zipfile

PREFIX = "tests/visual/baseline/"
START = "<!-- didaske-visual-diffs:start -->"
END = "<!-- didaske-visual-diffs:end -->"
WORKFLOWS = {"Verify reader and corpus", "Verify pull request"}
SHA = re.compile(r"[0-9a-f]{40}")
PATH = re.compile(r"tests/visual/baseline/(desktop|phone)/[A-Za-z0-9._-]+\.png")
CAPTURE = re.compile(r"(?:screenshots/)?results/playwright/[^/]+-(desktop|phone)(?:-retry\d+)?/([A-Za-z0-9._-]+)-(actual|expected|diff)\.png")
PNG = b"\x89PNG\r\n\x1a\n"
MAX_ARTIFACT = 150 * 1024 * 1024
# Legacy full diagnostic archives included traces; retain a separate bounded download cap.
MAX_DOWNLOAD = 512 * 1024 * 1024
MAX_IMAGE = 25 * 1024 * 1024


def blob_sha(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def archive_prefix(record):
    key = record["path"][len(PREFIX):-4]
    hashes = "-".join(record.get(k) or "missing" for k in ("before", "after", "diff"))
    return f"captures/{key}/{hashes}"


def record_key(record):
    return (record["path"], record.get("before"), record.get("after"), record.get("diff"))


def parse_report(data, run, head, attempt=1):
    """Only read named comparator PNGs, never extract or execute an artifact."""
    groups = {}
    total = 0
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for info in archive.infolist():
            match = CAPTURE.fullmatch(info.filename)
            if not match:
                continue
            project, name, kind = match.groups()
            if name in {".", ".."}:
                raise ValueError("Invalid screenshot name")
            if info.file_size > MAX_IMAGE or total + info.file_size > MAX_ARTIFACT:
                raise ValueError("Visual report exceeds bounded PNG size limit")
            raw = archive.read(info)
            total += len(raw)
            if not raw.startswith(PNG):
                raise ValueError(f"Invalid comparator PNG: {info.filename}")
            group = groups.setdefault((project, name, info.filename.rsplit('/', 1)[0]), {})
            key = {"expected": "before", "actual": "after", "diff": "diff"}[kind]
            if key in group:
                raise ValueError("Duplicate comparator image in artifact")
            group[key] = raw
    records, blobs = [], {}
    for (project, name, _), images in sorted(groups.items()):
        if "after" not in images:
            raise ValueError(f"Failed comparison has no actual PNG: {project}/{name}")
        record = {"path": f"{PREFIX}{project}/{name}.png", "run": run, "head": head, "attempt": attempt}
        record.update({kind: blob_sha(images[kind]) if kind in images else None for kind in ("before", "after", "diff")})
        records.append(record)
        blobs.update({record[kind]: raw for kind, raw in images.items()})
    return records, blobs


def validate_record(record):
    if not PATH.fullmatch(record["path"]) or not SHA.fullmatch(record["head"]):
        raise ValueError("Invalid visual evidence path or head")
    if not isinstance(record["run"], int) or record["run"] <= 0:
        raise ValueError("Invalid source run ID")
    if not isinstance(record.get("attempt", 1), int) or record.get("attempt", 1) <= 0:
        raise ValueError("Invalid source run attempt")
    for kind in ("before", "after", "diff"):
        value = record.get(kind)
        if value is not None and not SHA.fullmatch(value):
            raise ValueError("Invalid image blob SHA")
    if not record.get("after"):
        raise ValueError("Missing actual PNG")


def run_key(record):
    return (record["run"], record.get("attempt", 1))


def select_records(records, base, head, active_run=None):
    """Keep accepted failures matching current baselines and active failed comparisons.

    Never pass off an intermediate expected image as the PR base.
    """
    changed = {path for path in set(base) | set(head) if base.get(path) != head.get(path)}
    selected = []
    for path in sorted(changed):
        candidates = [r for r in records if r["path"] == path and r["after"] == head.get(path)]
        if candidates:
            selected.append(max(candidates, key=lambda r: (r.get("before") == base.get(path), run_key(r))))
    if active_run:
        selected.extend(r for r in records if run_key(r) == active_run and record_key(r) not in {record_key(x) for x in selected})
    missing = sorted(changed - {r["path"] for r in selected if r["after"] == head.get(r["path"])})
    return sorted(selected, key=lambda r: (r["path"], run_key(r))), missing


def caption_marker(record):
    return f'<!-- didaske-caption:{record["path"]}:{record.get("before") or "missing"}:{record["after"]} -->'


def captions_from(body):
    return dict(re.findall(r"(<!-- didaske-caption:[^\n]+? -->)\n([^\n]+)", (body or "").replace("\r\n", "\n")))


def replace_section(body, section):
    body = body or ""
    if START not in body and END not in body:
        return body.rstrip() + "\n\n" + section + "\n"
    if body.count(START) != 1 or body.count(END) != 1 or body.index(START) > body.index(END):
        raise ValueError("Invalid visual evidence section markers; refusing to overwrite PR description")
    return body[:body.index(START)] + section + body[body.index(END) + len(END):]


def render_section(repo, base_sha, head_sha, evidence_sha, records, base, head, missing, old_body):
    captions = captions_from(old_body)
    raw = f"https://raw.githubusercontent.com/{repo}/"
    lines = [START, "## Visual comparison failures — Before / Diff / After", "",
             "Only failed Playwright screenshot comparisons are included. Red highlights come from the original Playwright diff PNG; no extra comparison below the configured tolerance. Review unexpected changes before accepting baselines.", ""]
    if not records:
        lines += ["No archived failed screenshot comparisons match the current revision.", ""]
    for r in records:
        path = r["path"]
        project, name = path[len(PREFIX):-4].split("/", 1)
        prefix = f"{raw}{evidence_sha}/{archive_prefix(r)}"
        before = (f"{raw}{base_sha}/{path}" if r.get("before") and base.get(path) == r["before"]
                  else f"{prefix}/before.png" if r.get("before") else None)
        after = (f"{raw}{head_sha}/{path}" if head.get(path) == r["after"] else f"{prefix}/after.png")
        before_label = "Before (PR base)" if before and base.get(path) == r.get("before") else "Before (test reference)"
        after_label = "After (PR head)" if head.get(path) == r["after"] else "After (failed capture)"
        marker = caption_marker(r)
        caption = captions.get(marker, "Unreviewed: Playwright reported a visual mismatch; inspect the highlighted region and document the cause.")
        before_md = f"![Before]({before})" if before else "Reference missing"
        diff_md = f"![Diff]({prefix}/diff.png)" if r.get("diff") else "Playwright did not produce a diff PNG for this failure."
        diff_label = f"Diff · [failing CI run {r['run']}](https://github.com/{repo}/actions/runs/{r['run']})"
        lines += [f"### {name} · {project}", "", marker, caption, "",
                  f"| {before_label} | {diff_label} | {after_label} |", "|---|---|---|",
                  f"| {before_md} | {diff_md} | ![After]({after}) |", ""]
    if missing:
        lines += ["**Evidence gap:** changed baseline files without a matching archived failing comparison (not displayed as verified diffs):", ""]
        lines += [f"- `{path}`" for path in missing] + [""]
    return "\n".join(lines + [END])


class GitHub:
    def __init__(self, repo):
        if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
            raise ValueError("Invalid repository name")
        self.repo = repo

    def api(self, endpoint, method="GET", data=None, binary=False, missing=False):
        args = ["gh", "api", "--method", method, f"repos/{self.repo}/{endpoint}"]
        if data is not None:
            args += ["--input", "-"]
        result = subprocess.run(args, input=json.dumps(data).encode() if data is not None else None,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
        if result.returncode:
            if missing and b"HTTP 404" in result.stderr:
                return None
            raise RuntimeError(f"GitHub API {method} {endpoint} failed: {result.stderr.decode(errors='replace')}")
        return result.stdout if binary else json.loads(result.stdout)

    def pages(self, endpoint, key=None):
        for page in range(1, 1001):
            join = "&" if "?" in endpoint else "?"
            result = self.api(f"{endpoint}{join}per_page=100&page={page}")
            items = result[key] if key else result
            yield from items
            if len(items) < 100:
                return
        raise RuntimeError("GitHub pagination limit reached")

    def put_blob(self, data, expected=None):
        sha = self.api("git/blobs", "POST", {"encoding": "base64", "content": base64.b64encode(data).decode()})["sha"]
        if sha != (expected or blob_sha(data)):
            raise RuntimeError("GitHub returned an unexpected blob hash")
        return sha

    def baseline_hashes(self, commit):
        tree_sha = self.api(f"git/commits/{commit}")["tree"]["sha"]
        tree = self.api(f"git/trees/{tree_sha}?recursive=1")
        if tree.get("truncated"):
            raise RuntimeError("Truncated Git tree; cannot verify complete baseline list")
        return {entry["path"]: entry["sha"] for entry in tree["tree"] if entry["type"] == "blob" and PATH.fullmatch(entry["path"])}

    def read_evidence(self, number):
        branch = f"visual-evidence/pr-{number}"
        ref = self.api(f"git/ref/heads/{branch}", missing=True)
        if ref is None:
            return branch, None, {"version": 1, "records": [], "processed": [], "attempts": {}}
        sha = ref["object"]["sha"]
        content = self.api(f"contents/manifest.json?ref={sha}")
        manifest = json.loads(base64.b64decode(content["content"]))
        if manifest.get("version") != 1:
            raise ValueError("Unsupported visual evidence manifest")
        for record in manifest["records"]:
            validate_record(record)
        manifest.setdefault("processed", sorted({r["run"] for r in manifest["records"]}))
        manifest.setdefault("attempts", {str(run): 1 for run in manifest["processed"]})
        for record in manifest["records"]:
            key = str(record["run"])
            manifest["attempts"][key] = max(manifest["attempts"].get(key, 0), record.get("attempt", 1))
        return branch, sha, manifest

    def write_evidence(self, branch, old, manifest, records, blobs):
        entries = {}
        for sha, data in blobs.items():
            self.put_blob(data, sha)
        for record in records:
            for kind in ("before", "after", "diff"):
                if record.get(kind):
                    path = f"{archive_prefix(record)}/{kind}.png"
                    entries[path] = {"path": path, "mode": "100644", "type": "blob", "sha": record[kind]}
        manifest_sha = self.put_blob((json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode())
        entries["manifest.json"] = {"path": "manifest.json", "mode": "100644", "type": "blob", "sha": manifest_sha}
        tree = {"tree": list(entries.values())}
        if old:
            tree["base_tree"] = self.api(f"git/commits/{old}")["tree"]["sha"]
        tree_sha = self.api("git/trees", "POST", tree)["sha"]
        commit = self.api("git/commits", "POST", {"message": "Archive Playwright failed comparisons", "tree": tree_sha, "parents": [old] if old else []})["sha"]
        if old:
            self.api(f"git/refs/heads/{branch}", "PATCH", {"sha": commit, "force": False})
        else:
            self.api("git/refs", "POST", {"ref": f"refs/heads/{branch}", "sha": commit})
        return commit

    def report(self, run):
        artifacts = [a for a in self.pages(f"actions/runs/{run}/artifacts", "artifacts")
                     if a["name"] == "reader-test-report" and not a["expired"]]
        if not artifacts:
            return None
        artifact = max(artifacts, key=lambda a: a["id"])
        if artifact["size_in_bytes"] > MAX_DOWNLOAD:
            raise ValueError(f"Reader report {artifact['id']} exceeds size limit")
        return self.api(f"actions/artifacts/{artifact['id']}/zip", binary=True)


def eligible(run, repo, branch=None):
    return (run.get("event") == "pull_request" and run.get("name") in WORKFLOWS
            and (run.get("head_repository") or {}).get("full_name") == repo
            and (branch is None or run.get("head_branch") == branch))


def publish(gh, run_id):
    event = gh.api(f"actions/runs/{run_id}")
    if not eligible(event, gh.repo) or event.get("conclusion") not in {"success", "failure"}:
        print("Not an eligible completed same-repository PR run; skipping.")
        return
    branch = event["head_branch"]
    owner = gh.repo.split("/")[0]
    query = urllib.parse.urlencode({"state": "open", "head": f"{owner}:{branch}"})
    prs = [p for p in gh.pages(f"pulls?{query}") if (p["head"].get("repo") or {}).get("full_name") == gh.repo]
    if len(prs) != 1:
        print("No unique open same-repository PR for this run; skipping.")
        return
    pr = prs[0]
    number = pr["number"]
    query = urllib.parse.urlencode({"event": "pull_request", "branch": branch, "created": ">=" + pr["created_at"]})
    runs = [r for r in gh.pages(f"actions/runs?{query}", "workflow_runs") if eligible(r, gh.repo, branch)
            and r.get("conclusion") in {"success", "failure"} and r["created_at"] >= pr["created_at"]]
    if event["created_at"] >= pr["created_at"] and not any(r["id"] == run_id for r in runs):
        runs.append(event)
    evidence_branch, evidence, manifest = gh.read_evidence(number)
    processed = dict(manifest["attempts"])
    new_records, blobs = [], {}
    known = {(record_key(r), run_key(r)) for r in manifest["records"]}
    for run in sorted(runs, key=lambda r: r["id"]):
        attempt = run.get("run_attempt", 1)
        if run["conclusion"] != "failure" or processed.get(str(run["id"]), 0) >= attempt:
            continue
        report = gh.report(run["id"])
        if report is None:
            print(f"Run {run['id']} has no retained reader-test-report; cannot archive its comparison evidence.")
            continue
        found, images = parse_report(report, run["id"], run["head_sha"], attempt)
        for r in found:
            validate_record(r)
            if (record_key(r), run_key(r)) not in known:
                new_records.append(r)
                known.add((record_key(r), run_key(r)))
        blobs.update(images)
        processed[str(run["id"])] = attempt
    if new_records or processed != manifest["attempts"]:
        manifest["records"].extend(new_records)
        manifest["processed"] = sorted(map(int, processed))
        manifest["attempts"] = processed
        evidence = gh.write_evidence(evidence_branch, evidence, manifest, new_records, blobs)
    # Archive old failures even when newer commits exist, but show only evidence relevant to current PR.
    base_sha, head_sha = pr["base"]["sha"], pr["head"]["sha"]
    latest = max((r for r in runs if r["head_sha"] == head_sha), key=lambda r: r["id"], default=None)
    if latest is None:
        print("No completed verification for current head; leaving description unchanged.")
        return
    active_run = (latest["id"], latest.get("run_attempt", 1)) if latest["conclusion"] == "failure" else None
    merge_base = gh.api(f"compare/{base_sha}...{head_sha}?per_page=1")["merge_base_commit"]["sha"]
    base, head = gh.baseline_hashes(merge_base), gh.baseline_hashes(head_sha)
    selected, missing = select_records(manifest["records"], base, head, active_run)
    # Avoid unnecessary description edits on PRs that have no visual changes or prior managed section.
    current = gh.api(f"pulls/{number}")
    if current["state"] != "open" or current["head"]["sha"] != head_sha or current["base"]["sha"] != base_sha:
        print("PR changed during evidence collection; refusing stale description update.")
        return
    body = current.get("body") or ""
    if not selected and not missing and START not in body:
        print("No failed screenshot comparison evidence to display.")
        return
    section = render_section(gh.repo, merge_base, head_sha, evidence, selected, base, head, missing, body)
    updated = replace_section(body, section)
    if len(updated) > 65536:
        raise RuntimeError("PR description exceeds GitHub's 65,536-character limit; evidence is archived, manual review required")
    if updated != body:
        gh.api(f"pulls/{number}", "PATCH", {"body": updated})
    print(f"PR #{number}: {len(selected)} failed comparisons, {len(missing)} evidence gaps; evidence commit {evidence}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True)
    parser.add_argument("--run", required=True, type=int)
    args = parser.parse_args()
    publish(GitHub(args.repo), args.run)


if __name__ == "__main__":
    main()
