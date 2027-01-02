"""Generate an evidence-only manifest from fresh Playwright snapshots."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

PATTERN = re.compile(r"tests/visual/baseline/(desktop|phone)/[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.png")
ROOT = Path("tests/visual/baseline")


def tracked():
    paths = subprocess.check_output(["git", "ls-files", "-z", "--", str(ROOT)]).decode().split("\0")
    result = sorted(p for p in paths if PATTERN.fullmatch(p))
    if not result:
        raise ValueError("No tracked comparator snapshots")
    return result


def current():
    return sorted(p.as_posix() for p in ROOT.rglob("*.png"))


def prepare():
    # The isolated Actions checkout is not the normal verification checkout.
    # Remove ALL expected PNGs so even passing comparisons write fresh bytes.
    expected = tracked()
    if current() != expected:
        raise ValueError("Unexpected existing comparator inventory")
    for p in expected:
        Path(p).unlink()


def collect(output, base, run, attempt):
    expected = tracked()
    if current() != expected:
        raise ValueError("Missing or unexpected freshly generated comparators")
    output = Path(output)
    output.mkdir(parents=True, exist_ok=False)
    hashes = {}
    for p in expected:
        src = Path(p)
        if src.is_symlink() or not src.is_file():
            raise ValueError("Unsafe capture")
        raw = src.read_bytes()
        if not raw.startswith(b"\x89PNG\r\n\x1a\n") or len(raw)>4*1024*1024:
            raise ValueError("Invalid capture")
        dest = output / p
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
        hashes[p] = hashlib.sha256(raw).hexdigest()
    manifest = dict(version=1, base=base, run=run, attempt=attempt, captures=hashes)
    (output / "manifest.json").write_text(json.dumps(manifest, sort_keys=True)+"\n")
    print(f"Verified {len(hashes)} freshly generated exact test captures")


def main():
    if sys.argv[1:] == ["prepare"]:
        prepare()
    elif len(sys.argv)==3 and sys.argv[1]=="collect":
        base=os.environ["GITHUB_SHA"]
        if not re.fullmatch("[0-9a-f]{40}",base):
            raise ValueError("Invalid base SHA")
        collect(sys.argv[2],base,int(os.environ["GITHUB_RUN_ID"]),int(os.environ["GITHUB_RUN_ATTEMPT"]))
    else:
        raise ValueError("Expected prepare or collect OUTPUT")


if __name__ == "__main__":
    main()
