"""Check that official Pages packaging preserves every verified site file."""
import argparse
import hashlib
import tarfile


def inventory(filename):
    files = {}
    with tarfile.open(filename, "r:") as archive:
        for member in archive:
            archive.members.clear()
            if member.isdir():
                continue
            if not member.isfile() or not member.name.startswith("./"):
                raise ValueError(f"Unexpected member in {filename}: {member.name}")
            path = member.name[2:]
            if any(part in ("", ".", "..", ".git", ".github") for part in path.split("/")) or path in files:
                raise ValueError(f"Unsafe, excluded or duplicate path in {filename}: {path}")
            with archive.extractfile(member) as payload:
                files[path] = (member.size, hashlib.file_digest(payload, "sha256").hexdigest())
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original")
    parser.add_argument("repacked")
    args = parser.parse_args()
    original, repacked = inventory(args.original), inventory(args.repacked)
    missing = original.keys() - repacked.keys()
    extra = repacked.keys() - original.keys()
    changed = {path for path in original.keys() & repacked.keys() if original[path] != repacked[path]}
    if missing or extra or changed:
        raise SystemExit(f"Pages repack differs: missing={len(missing)} {sorted(missing)[:5]}, "
                         f"extra={len(extra)} {sorted(extra)[:5]}, changed={len(changed)} {sorted(changed)[:5]}")
    print(f"Official Pages archive preserves {len(original)} files and {sum(size for size, _ in original.values())} bytes.")


if __name__ == "__main__":
    main()
