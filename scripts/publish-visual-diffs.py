#!/usr/bin/env python3
"""Archive failed assertions and independent base/integrated PR visual comparisons.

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
PAIR_START = "<!-- didaske-paired-visual-diffs:start -->"
PAIR_END = "<!-- didaske-paired-visual-diffs:end -->"
PAIR_PREFIX = "paired-views/"
PAIR_PATH = re.compile(r"paired-views/(desktop|phone)/(pl|en)-[A-Za-z0-9._-]+\.png")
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
    if record.get("kind") == "paired":
        return f"pairs/{record['run']}-{record.get('attempt', 1)}/{record['path'][len(PAIR_PREFIX):-4]}"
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
    paired = record.get("kind") == "paired"
    pattern = PAIR_PATH if paired else PATH
    if not pattern.fullmatch(record["path"]) or not SHA.fullmatch(record["head"]):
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
    if paired and (not SHA.fullmatch(record.get("base", "")) or not SHA.fullmatch(record.get("integrated", ""))
                   or not record.get("before") or not record.get("diff")):
        raise ValueError("Incomplete paired comparison")


def run_key(record):
    return (record["run"], record.get("attempt", 1))


def select_records(records, base, head, active_run=None):
    """Keep accepted failures matching current baselines and active failed comparisons.

    Never pass off an intermediate expected image as the PR base.
    """
    records = [r for r in records if r.get("kind") != "paired"]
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
    body = (body or "").replace("\r\n", "\n")
    cached = {}
    for value in re.findall(r"<!-- didaske-caption-cache\n(.*?)\n-->", body, re.S):
        try:
            candidate = json.loads(value)
            if isinstance(candidate, dict):
                cached.update({k:v for k,v in candidate.items() if isinstance(k,str) and isinstance(v,str)})
        except ValueError:
            pass
    cached.update(dict(re.findall(r"(<!-- didaske-caption:[^\n]+? -->)\n([^\n]+)", body)))
    return cached


def caption_cache(body, rendered):
    # Preserve only human-reviewed captions that are not currently rendered.
    # Encode hyphens/angle brackets so text cannot close the HTML comment.
    missing = {k:v for k,v in captions_from(body).items() if k not in rendered and not v.startswith("Unreviewed:")}
    if not missing:
        return ""
    data = json.dumps(missing, ensure_ascii=True).replace("-", r"\u002d").replace("<", r"\u003c").replace(">", r"\u003e")
    return "\n<!-- didaske-caption-cache\n"+data+"\n-->\n"


def prioritize_pairs(body):
    # Keep unmanaged text in place; put actual master/PR images above frozen
    # comparator evidence, regardless of the previous managed-section order.
    if START not in body or PAIR_START not in body or body.index(PAIR_START)<body.index(START):
        return body
    start, end = body.index(START), body.index(END)+len(END)
    pstart, pend = body.index(PAIR_START), body.index(PAIR_END)+len(PAIR_END)
    if end>pstart:
        raise ValueError("Overlapping visual evidence sections")
    return body[:start]+body[pstart:pend]+body[end:pstart]+body[start:end]+body[pend:]



def replace_section(body, section, start=START, end=END):
    body = body or ""
    if start not in body and end not in body:
        return body.rstrip() + "\n\n" + section + "\n"
    if body.count(start) != 1 or body.count(end) != 1 or body.index(start) > body.index(end):
        raise ValueError("Invalid visual evidence section markers; refusing to overwrite PR description")
    return body[:body.index(start)] + section + body[body.index(end) + len(end):]


def render_section(repo, base_sha, head_sha, evidence_sha, records, base, head, missing, old_body):
    captions = captions_from(old_body)
    raw = f"https://raw.githubusercontent.com/{repo}/"
    lines = [START, "## Playwright assertion failures — frozen reference / Diff / After", "",
             "These are frozen test references, NOT screenshots of the current master build. The live master / integrated PR comparisons are in the separate section above. Red highlights are the original Playwright diff; review unexpected changes before accepting baselines.", ""]
    if not records:
        lines += ["No archived failed screenshot comparisons match the current revision.", ""]
    for r in records:
        path = r["path"]
        project, name = path[len(PREFIX):-4].split("/", 1)
        prefix = f"{raw}{evidence_sha}/{archive_prefix(r)}"
        before = (f"{raw}{base_sha}/{path}" if r.get("before") and base.get(path) == r["before"]
                  else f"{prefix}/before.png" if r.get("before") else None)
        after = (f"{raw}{head_sha}/{path}" if head.get(path) == r["after"] else f"{prefix}/after.png")
        before_label = "Before (test reference)"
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


def parse_paired_report(data, run, head, attempt=1, allow_prior_attempt=False):
    """Validate a complete paired capture without extracting or executing ZIP data."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        files = {info.filename: info for info in entries if not info.is_dir()}
        if len(files) != sum(not info.is_dir() for info in entries):
            raise ValueError("Duplicate paired artifact entry")
        meta = files.get("manifest.json")
        if not meta or meta.file_size > 128 * 1024:
            raise ValueError("Missing or oversized paired manifest")
        manifest = json.loads(archive.read(meta))
        artifact_attempt = manifest.get("attempt")
        attempt_matches = (type(artifact_attempt) is int and artifact_attempt > 0
                           and (artifact_attempt == attempt or allow_prior_attempt and artifact_attempt < attempt))
        if (manifest.get("version") != 1 or manifest.get("run") != run or not attempt_matches
                or manifest.get("head") != head or manifest.get("tolerance") != 0.001
                or not SHA.fullmatch(manifest.get("base", "")) or not SHA.fullmatch(manifest.get("integrated", ""))):
            raise ValueError("Paired manifest does not describe this verification run")
        cases = manifest.get("cases")
        if not isinstance(cases, list) or not 4 <= len(cases) <= 400:
            raise ValueError("Invalid paired case inventory")
        seen, names, expected_files = set(), set(), {"manifest.json"}
        records, blobs, total = [], {}, 0
        for case in cases:
            project, name = case["project"], case["name"]
            path = f"{PAIR_PREFIX}{project}/{name}.png"
            if not PAIR_PATH.fullmatch(path) or path in seen or type(case["changed"]) is not bool:
                raise ValueError("Invalid or duplicate paired case")
            seen.add(path)
            names.add(name[3:])
            if not case["changed"]:
                continue
            record = {"kind": "paired", "path": path, "run": run, "head": head, "attempt": artifact_attempt,
                      "base": manifest["base"], "integrated": manifest["integrated"]}
            for kind in ("before", "after", "diff"):
                filename = f"pairs/{project}/{name}/{kind}.png"
                expected_files.add(filename)
                info = files.get(filename)
                if info is None or info.file_size > MAX_IMAGE or total + info.file_size > MAX_ARTIFACT:
                    raise ValueError("Missing or oversized paired PNG")
                raw = archive.read(info)
                total += len(raw)
                if not raw.startswith(PNG):
                    raise ValueError("Invalid paired PNG")
                record[kind] = blob_sha(raw)
                blobs[record[kind]] = raw
            validate_record(record)
            records.append(record)
        complete = {f"{PAIR_PREFIX}{p}/{locale}-{name}.png"
                    for p in ("desktop", "phone") for locale in ("pl", "en") for name in names}
        if seen != complete or set(files) != expected_files:
            raise ValueError("Incomplete paired inventory or unexpected artifact files")
        summary = {k: manifest[k] for k in ("base", "head", "integrated", "run", "attempt")}
        summary.update(checked=len(seen), changed=len(records))
        return summary, records, blobs


def validate_pair_summary(key, summary, records):
    if any(type(summary.get(k)) is not int or summary[k] <= 0 for k in ("run", "attempt", "checked")):
        raise ValueError("Invalid paired run summary")
    if key != f"{summary['run']}-{summary['attempt']}" or any(
            not SHA.fullmatch(summary.get(k, "")) for k in ("base", "head", "integrated")):
        raise ValueError("Invalid paired run revisions")
    found = [r for r in records if r.get("kind") == "paired"
             and run_key(r) == (summary["run"], summary["attempt"])]
    if (type(summary.get("changed")) is not int or summary["changed"] != len(found)
            or not 0 <= summary["changed"] <= summary["checked"] <= 400
            or any(any(r[k] != summary[k] for k in ("base", "head", "integrated")) for r in found)):
        raise ValueError("Paired run summary does not match archived comparisons")


def pair_gallery_path(summary):
    return f"paired-gallery/{summary['run']}-{summary['attempt']}.md"


def paired_rows(records, image_base, captions=None, repo=None):
    captions = captions or {}
    lines = []
    for r in sorted(records, key=lambda x: x["path"]):
        project, name = r["path"][len(PAIR_PREFIX):-4].split("/", 1)
        marker = caption_marker(r)
        prefix = image_base + archive_prefix(r)
        diff_label = f"Diff · [CI run {r['run']}](https://github.com/{repo}/actions/runs/{r['run']})" if repo else "Diff"
        lines += [f"### {name} · {project}", "", marker,
                  captions.get(marker, "Unreviewed: actual base/integrated build difference above visual tolerance."), "",
                  f"| Before (base build) | {diff_label} | After (integrated PR build) |", "|---|---|---|",
                  f"| ![Before]({prefix}/before.png) | ![Diff]({prefix}/diff.png) | ![After]({prefix}/after.png) |", ""]
    return lines


def render_paired_section(repo, evidence, summary, records, body, limit=None, *, expected_base=None, expected_head=None, merged=False):
    if summary is None:
        return "\n".join([PAIR_START, "## Base / PR visual comparison", "",
                           "No complete paired capture matches the current PR revision.",
                           f"Waiting for actual master `{expected_base or 'unknown'}` / PR head `{expected_head or 'unknown'}` CI evidence. Historical images are not shown as current.", PAIR_END])
    gallery = f"https://github.com/{repo}/blob/{evidence}/{pair_gallery_path(summary)}"
    source = f"https://github.com/{repo}/actions/runs/{summary['run']}"
    lines = [PAIR_START, "## Base / PR visual comparison", "",
             f"[CI run {summary['run']} attempt {summary['attempt']}]({source}): {summary['checked']} views compared; "
             f"{summary['changed']} changed above the standard tolerance.",
             f"Compared {'master at integration' if merged else 'current master'} `{summary['base']}` · PR head `{summary['head']}` · integrated PR `{summary['integrated']}`.",
             "Independent of test success. Only changed views are included; the normal regression assertions remain separate.",
             f"[Complete immutable gallery]({gallery})", ""]
    shown = records if limit is None else records[:limit]
    if len(shown) < len(records):
        lines += [f"GitHub description limit: showing {len(shown)} of {len(records)} changed views here; "
                  "the linked gallery contains every comparison.", ""]
    lines += paired_rows(shown, f"https://raw.githubusercontent.com/{repo}/{evidence}/", captions_from(body), repo)
    return "\n".join(lines + [PAIR_END])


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
            return branch, None, {"version": 1, "records": [], "processed": [], "attempts": {}, "paired_runs": {}}
        sha = ref["object"]["sha"]
        content = self.api(f"contents/manifest.json?ref={sha}")
        manifest = json.loads(base64.b64decode(content["content"]))
        if manifest.get("version") != 1:
            raise ValueError("Unsupported visual evidence manifest")
        for record in manifest["records"]:
            validate_record(record)
        manifest.setdefault("paired_runs", {})
        for key, summary in manifest["paired_runs"].items():
            validate_pair_summary(key, summary, manifest["records"])
        manifest.setdefault("processed", sorted({r["run"] for r in manifest["records"] if r.get("kind") != "paired"}))
        manifest.setdefault("attempts", {str(run): 1 for run in manifest["processed"]})
        for record in manifest["records"]:
            if record.get("kind") == "paired":
                continue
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
        # Immutable complete galleries also handle GitHub's description size limit.
        for summary in manifest.get("paired_runs", {}).values():
            pairs = [r for r in manifest["records"] if r.get("kind") == "paired"
                     and run_key(r) == (summary["run"], summary["attempt"])]
            gallery = ["# Base / integrated PR visual comparison", "",
                       f"Run {summary['run']}; {summary['checked']} checked, {summary['changed']} changed.", "",
                       *paired_rows(pairs, "../", repo=self.repo)]
            gallery_path = pair_gallery_path(summary)
            entries[gallery_path] = {"path": gallery_path, "mode": "100644", "type": "blob",
                                     "sha": self.put_blob(("\n".join(gallery)+"\n").encode())}
        manifest_sha = self.put_blob((json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode())
        entries["manifest.json"] = {"path": "manifest.json", "mode": "100644", "type": "blob", "sha": manifest_sha}
        # GitHub can time out on one large tree request even when all blobs exist.
        # Chain small tree objects without publishing partial commits or refs.
        pending = list(entries.values())
        tree_sha = self.api(f"git/commits/{old}")["tree"]["sha"] if old else None
        for offset in range(0, len(pending), 12):
            tree = {"tree": pending[offset:offset + 12]}
            if tree_sha:
                tree["base_tree"] = tree_sha
            tree_sha = self.api("git/trees", "POST", tree)["sha"]
        commit = self.api("git/commits", "POST", {"message": "Archive Playwright visual comparisons", "tree": tree_sha, "parents": [old] if old else []})["sha"]
        if old:
            self.api(f"git/refs/heads/{branch}", "PATCH", {"sha": commit, "force": False})
        else:
            self.api("git/refs", "POST", {"ref": f"refs/heads/{branch}", "sha": commit})
        return commit

    def report(self, run, name="reader-test-report"):
        artifacts = [a for a in self.pages(f"actions/runs/{run}/artifacts", "artifacts")
                     if a["name"] == name and not a["expired"]]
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
    query = urllib.parse.urlencode({"state": "all", "head": f"{owner}:{branch}"})
    prs = [p for p in gh.pages(f"pulls?{query}") if (p["head"].get("repo") or {}).get("full_name") == gh.repo
           and p["created_at"] <= event["created_at"]
           and (p["state"] == "open" or p.get("merged_at") and event["created_at"] <= p["merged_at"])]
    associated = {p["number"] for p in event.get("pull_requests", [])}
    if associated:
        prs = [p for p in prs if p["number"] in associated]
    elif len(prs) > 1:
        prs = [p for p in prs if p["head"]["sha"] == event["head_sha"]]
    if len(prs) != 1:
        print("No unique eligible same-repository PR for this run; skipping.")
        return
    pr = prs[0]
    number = pr["number"]
    query = urllib.parse.urlencode({"event": "pull_request", "branch": branch, "created": ">=" + pr["created_at"]})
    runs = [r for r in gh.pages(f"actions/runs?{query}", "workflow_runs") if eligible(r, gh.repo, branch)
            and r.get("conclusion") in {"success", "failure"} and r["created_at"] >= pr["created_at"]
            and (not pr.get("merged_at") or r["created_at"] <= pr["merged_at"])]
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
    paired_changed = False
    for run in sorted(runs, key=lambda r: r["id"]):
        attempt = run.get("run_attempt", 1)
        current_key = f"{run['id']}-{attempt}"
        if current_key in manifest["paired_runs"]:
            continue
        pair_data = gh.report(run["id"], "paired-visual-evidence")
        if pair_data is None:
            continue
        summary, found, images = parse_paired_report(
            pair_data, run["id"], run["head_sha"], attempt, allow_prior_attempt=True)
        key = f"{run['id']}-{summary['attempt']}"
        validate_pair_summary(key, summary, found)
        # Verify the exact tested integration, not an arbitrary pair of revision strings.
        parents = gh.api(f"git/commits/{summary['integrated']}")["parents"]
        if [p["sha"] for p in parents] != [summary["base"], summary["head"]]:
            raise ValueError("Paired evidence does not match the integrated PR parents")
        existing = manifest["paired_runs"].get(key)
        if summary["attempt"] < attempt:
            state = "already archived" if existing else "recorded from retained artifact"
            print(f"Run {run['id']} attempt {attempt} uses paired artifact from attempt {summary['attempt']} ({state}).")
        if existing:
            if existing != summary:
                raise ValueError("Retained paired artifact differs from archived attempt")
            continue
        manifest["paired_runs"][key] = summary
        new_records.extend(found)
        blobs.update(images)
        paired_changed = True
    if new_records or processed != manifest["attempts"] or paired_changed:
        manifest["records"].extend(new_records)
        manifest["processed"] = sorted(map(int, processed))
        manifest["attempts"] = processed
        evidence = gh.write_evidence(evidence_branch, evidence, manifest, new_records, blobs)
    render_current(gh, number, manifest, evidence, runs)


def run_matches(run, number, base, head):
    return run.get("head_sha")==head and any(
        p.get("number")==number and p.get("base",{}).get("sha")==base
        and p.get("head",{}).get("sha")==head for p in run.get("pull_requests",[]))


def render_current(gh, number, manifest, evidence, runs=()):
    """Render from live PR refs, not the event's stale PR snapshot."""
    pr=gh.api(f"pulls/{number}")
    if pr["state"]!="open" and not pr.get("merged_at"):
        return
    merged=bool(pr.get("merged_at"))
    head_sha=pr["head"]["sha"]
    base_sha=pr["base"]["sha"]
    if not merged:
        ref=pr["base"]["ref"]
        base_sha=gh.api("git/ref/heads/"+ref)["object"]["sha"]
        if pr["base"]["sha"]!=base_sha:
            print(f"PR #{number}: base metadata is stale; hiding outdated capture until refreshed.")
    body=pr.get("body") or ""
    # Only a paired artifact with the exact base and PR head may be displayed.
    # For a merged PR freeze its final integrated comparison historically.
    summaries=[x for x in manifest["paired_runs"].values()
               if x["head"]==head_sha and (merged or x["base"]==base_sha)]
    pair_summary=max(summaries,key=lambda x:(x["run"],x["attempt"]),default=None)
    valid_runs=[x for x in runs if (x["head_sha"]==head_sha if merged else run_matches(x,number,base_sha,head_sha))]
    latest=max(valid_runs,key=lambda x:x["id"],default=None)
    active_run=(latest["id"],latest.get("run_attempt",1)) if latest and latest["conclusion"]=="failure" else None
    if not latest and pair_summary and manifest["attempts"].get(str(pair_summary["run"]))==pair_summary["attempt"]:
        # Scheduled refresh has no workflow event; use only the exact archived
        # run that proved the current base and head.
        active_run=(pair_summary["run"],pair_summary["attempt"])
    # Failed assertions are historical test references. Only active matching
    # runs or archived captures that match committed head baselines are shown.
    merge_base=gh.api(f"compare/{base_sha}...{head_sha}?per_page=1")["merge_base_commit"]["sha"]
    base,head=gh.baseline_hashes(merge_base),gh.baseline_hashes(head_sha)
    selected,missing=select_records(manifest["records"],base,head,active_run)
    updated=body
    if selected or missing or START in body:
        section=render_section(gh.repo,merge_base,head_sha,evidence,selected,base,head,missing,body)
        updated=replace_section(updated,section)
    if pair_summary or PAIR_START in body or START in body or selected or missing:
        pairs=sorted((r for r in manifest["records"] if r.get("kind")=="paired" and pair_summary
                      and run_key(r)==(pair_summary["run"],pair_summary["attempt"])),key=lambda r:r["path"])
        for limit in range(len(pairs),-1,-1):
            section=render_paired_section(gh.repo,evidence,pair_summary,pairs,body,limit,
                                          expected_base=base_sha,expected_head=head_sha,merged=merged)
            candidate=replace_section(updated,section,PAIR_START,PAIR_END)
            cache=caption_cache(body,candidate)
            if cache:
                candidate=candidate.replace(PAIR_END,cache+PAIR_END,1)
            candidate=prioritize_pairs(candidate)
            if len(candidate)<=65536:
                updated=candidate
                break
        else:
            raise RuntimeError("PR description has no room even for the paired gallery link")
    if len(updated)>65536:
        raise RuntimeError("PR description exceeds GitHub's 65,536-character limit; evidence is archived")
    if updated!=body:
        # A concurrent push, new publication or manual caption edit makes this
        # render stale. The next event or periodic sweep will retry.
        current=gh.api(f"pulls/{number}")
        if (current["state"]!=pr["state"] or current["head"]["sha"]!=head_sha
                or current["base"].get("ref")!=pr["base"].get("ref")
                or (current.get("body") or "")!=body
                or (not merged and gh.api("git/ref/heads/"+pr["base"]["ref"])["object"]["sha"]!=base_sha)):
            print(f"PR #{number}: changed during render; refusing stale description update.")
            return
        gh.api(f"pulls/{number}","PATCH",{"body":updated})
    print(f"PR #{number}: {len(selected)} failed comparisons, {len(missing)} evidence gaps; paired={pair_summary}; evidence commit {evidence}")


def refresh_open(gh):
    """No builds, no branch writes, no model calls; only fresh managed descriptions."""
    errors=[]
    for pr in gh.pages("pulls?state=open&base=master"):
        body=pr.get("body") or ""
        if ((pr.get("head",{}).get("repo") or {}).get("full_name")!=gh.repo
                or (pr.get("base",{}).get("repo") or {}).get("full_name")!=gh.repo
                or (START not in body and PAIR_START not in body)):
            continue
        try:
            _,evidence,manifest=gh.read_evidence(pr["number"])
            # Retain exact current assertion failures even if the separate
            # paired capture failed or is still missing.
            query=urllib.parse.urlencode({"head_sha":pr["head"]["sha"],"event":"pull_request"})
            runs=[x for x in gh.pages("actions/runs?"+query,"workflow_runs")
                  if eligible(x,gh.repo) and x.get("conclusion") in {"success","failure"}]
            render_current(gh,pr["number"],manifest,evidence,runs)
        except (RuntimeError,ValueError,KeyError) as exc:
            print(f"PR #{pr['number']}: refresh failed: {type(exc).__name__}")
            errors.append(pr["number"])
    if errors:
        raise RuntimeError(f"Unable to refresh visual evidence for PRs: {errors}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True)
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--run", type=int)
    group.add_argument("--refresh-open", action="store_true")
    args = parser.parse_args()
    gh=GitHub(args.repo)
    if args.refresh_open:
        refresh_open(gh)
    else:
        publish(gh,args.run)


if __name__ == "__main__":
    main()

