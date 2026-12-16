#!/usr/bin/env python3
"""Disable the unused Microsoft APT feed on disposable Ubuntu CI runners."""
import re
from pathlib import Path
from urllib.parse import urlsplit


def microsoft(uri):
    return urlsplit(uri).hostname == "packages.microsoft.com"


def filter_list(text):
    def disable(match):
        if microsoft(match.group(1)):
            return "# Disabled in Didaske CI: " + match.group(0)
        return match.group(0)

    return re.sub(
        r"(?m)^[ \t]*deb(?:-src)?[ \t]+(?:\[[^\]\n]*\][ \t]+)?(\S+)[^\n]*",
        disable, text,
    )


def filter_sources(text):
    # A deb822 file can contain multiple stanzas and a stanza can contain
    # multiple URIs. Preserve non-Microsoft sources, including mixed stanzas.
    def filter_stanza(stanza):
        match = re.search(
            r"(?im)^URIs:[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)", stanza
        )
        if not match:
            return stanza
        uris = match.group(1).split()
        remaining = [uri for uri in uris if not microsoft(uri)]
        if remaining == uris:
            return stanza
        if not remaining:
            return ""
        return stanza[:match.start()] + "URIs: " + " ".join(remaining) + stanza[match.end():]

    parts = re.split(r"(\n[ \t]*\n)", text)
    return "".join(filter_stanza(part) if i % 2 == 0 else part
                   for i, part in enumerate(parts))


def disable_microsoft_sources(apt_root):
    root = Path(apt_root)
    paths = [root / "sources.list"]
    for pattern in ("*.list", "*.sources"):
        paths.extend(sorted((root / "sources.list.d").glob(pattern)))
    for path in paths:
        if not path.is_file():
            continue
        original = path.read_text(encoding="utf-8")
        updated = (filter_sources if path.suffix == ".sources" else filter_list)(original)
        if updated != original:
            path.write_text(updated, encoding="utf-8")
            print(f"Disabled unused Microsoft APT source in {path}")


if __name__ == "__main__":
    disable_microsoft_sources("/etc/apt")
