"""Monotonic stable desktop publication; never remove a release or tag."""
import argparse
import json
import re
import subprocess

VERSION = re.compile(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")


def version(tag):
    match = VERSION.fullmatch(tag) if isinstance(tag, str) else None
    if not match:
        raise ValueError(f"Expected a numeric stable release tag, got {tag!r}")
    return tuple(map(int, match.groups()))


def highest_stable(repo):
    """Read every page, including releases not currently marked Latest."""
    output = subprocess.check_output(
        ["gh", "api", "--paginate", "--slurp",
         f"repos/{repo}/releases?per_page=100"], text=True
    )
    tags = []
    for page in json.loads(output):
        for release in page:
            if release["draft"] or release["prerelease"]:
                continue
            tag = release["tag_name"]
            # Owner-testing and Flatpak archives are not desktop versions.
            if isinstance(tag, str) and VERSION.fullmatch(tag):
                tags.append(tag)
    return max(tags, key=version, default=None)


def latest(repo):
    result = subprocess.run(
        ["gh", "api", f"repos/{repo}/releases/latest"],
        text=True, capture_output=True, check=False,
    )
    if result.returncode:
        # A first release has no latest stable release yet. Do not treat
        # authentication, rate limiting, network or other failures as absence.
        if result.stderr.strip() == "gh: Not Found (HTTP 404)":
            return None
        raise RuntimeError(f"Unable to read latest stable release: {result.stderr.strip()}")
    release = json.loads(result.stdout)
    if release["draft"] is not False or release["prerelease"] is not False:
        raise ValueError("Latest release is not a published stable release")
    tag = release["tag_name"]
    version(tag)
    return tag


def may_publish(candidate, current):
    candidate_version = version(candidate)
    return current is None or candidate_version >= version(current)


def publication_floor(repo):
    """A wrongly set Latest pointer must not permit numerical rollback."""
    highest = highest_stable(repo)
    current = latest(repo)
    return max((tag for tag in (current, highest) if tag is not None),
               key=version, default=None)


def promote_verified(repo, candidate):
    current = publication_floor(repo)
    if not may_publish(candidate, current):
        # A newer release may have appeared since the first check.
        print(f"Skipping superseded candidate {candidate}; highest stable is {current}")
        return
    pointer = latest(repo)
    if not may_publish(candidate, pointer):
        print(f"Skipping superseded candidate {candidate}; latest is {pointer}")
        return
    if pointer != candidate:
        subprocess.run(["gh", "release", "edit", candidate, "--repo", repo,
                        "--prerelease=false", "--latest"], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check", "promote-verified"))
    parser.add_argument("repo")
    parser.add_argument("tag")
    args = parser.parse_args()
    version(args.tag)
    if args.command == "check":
        print("true" if may_publish(args.tag, publication_floor(args.repo)) else "false")
    else:
        promote_verified(args.repo, args.tag)


if __name__ == "__main__":
    main()
