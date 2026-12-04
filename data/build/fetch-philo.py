#!/usr/bin/env python3
"""Reproduce the checked-in source archive from the public pinned Git blobs."""
import concurrent.futures
import hashlib
import json
import tempfile
import urllib.request
import zipfile
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[2] / "input-raw/philo"


def main():
    lock = json.loads((SOURCE / "source-lock.json").read_text())
    base = f"https://raw.githubusercontent.com/{lock['repository']}/{lock['revision']}/"

    def download(item):
        path, expected = item
        with urllib.request.urlopen(base + path, timeout=60) as response:
            data = response.read()
        if hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest() != expected:
            raise ValueError(f"Git blob mismatch for {path}")
        return path, data

    with tempfile.TemporaryDirectory(dir=SOURCE) as temp:
        output = Path(temp) / "first1k-tlg0018.zip"
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool, zipfile.ZipFile(output, "w") as archive:
            for path, data in pool.map(download, sorted(lock["blobs"].items())):
                entry = zipfile.ZipInfo(path)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        output.replace(SOURCE / output.name)


if __name__ == "__main__":
    main()
