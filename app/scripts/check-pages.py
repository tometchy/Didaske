"""Independently verify the Pages artifact, SQLite navigation and locale sitemaps."""
import argparse
import gzip
import hashlib
import io
import json
import re
import sqlite3
import sys
import tarfile
from collections import Counter
from functools import lru_cache
from html import unescape
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parents[2]
dist = root / "app/dist-preview"
config = json.loads((root / "app/src/app-config.json").read_bytes())
base_url = config["siteOrigin"].rstrip("/") + config["basePath"]
sitemap = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
xhtml = "{http://www.w3.org/1999/xhtml}"
families = {
    "tag": ("Tag/{}/", "SELECT slug FROM tags"),
    "verse": ("Biblia/Werset/{}/{}/{}/", "SELECT DISTINCT b.abbr,v.chapter,v.verse FROM verses v JOIN books b USING(book_id) WHERE v.source_id!='LXX'"),
    "lxxVerse": ("Biblia/LXX/{}/{}/#v{}", "SELECT b.abbr,v.chapter,v.verse FROM verses v JOIN books b USING(book_id) WHERE v.source_id='LXX'"),
    "chapter": ("Biblia/{}/{}/{}/", "SELECT DISTINCT source_id,b.abbr,v.chapter FROM verses v JOIN books b USING(book_id)"),
    "note": ("Biblia/Werset/{}/{}/{}/#note-{}", "SELECT b.abbr,v.chapter,v.verse,v.note_ordinal FROM verse_footnotes v JOIN books b USING(book_id) WHERE v.source_id='TNP'"),
    "editionNote": ("Biblia/Werset/{}/{}/{}/#note-{}-{}", "SELECT b.abbr,v.chapter,v.verse,v.source_id,v.note_ordinal FROM verse_footnotes v JOIN books b USING(book_id) WHERE v.source_id!='TNP'"),
    "word": ("Biblia/Werset/{}/{}/{}/#word-{}", "SELECT b.abbr,v.chapter,v.verse,v.position FROM strong_tokens v JOIN books b USING(book_id)"),
    "family": ("Dictionary/family/{}/", "SELECT family FROM greek_families"),
    "entry": ("Dictionary/{}/", "SELECT DISTINCT form_key FROM form_senses"),
}

def relative(url):
    if not url.startswith(base_url):
        raise ValueError("Unexpected origin or base path in " + url)
    result = unquote(url[len(base_url):])
    if ".." in result.split("/") or result.startswith("/") or urlsplit(url).query or urlsplit(url).fragment:
        raise ValueError("Unsafe sitemap path " + url)
    return result

def read_sitemap(compressed, seen, locales):
    for entry in ET.fromstring(gzip.decompress(compressed)).iterfind(sitemap + "url"):
        path = relative(entry.findtext(sitemap + "loc"))
        locale, rest = path.split("/", 1)
        if locale not in ("pl", "en") or path in seen:
            raise ValueError("Unexpected locale or duplicate in sitemap: " + path)
        seen.add(path)
        alternates = [(link.get("hreflang"), relative(link.get("href")))
                      for link in entry.findall(xhtml + "link") if link.get("rel") == "alternate"]
        if sorted(alternates) != [("en", "en/" + rest), ("pl", "pl/" + rest), ("x-default", "pl/" + rest)]:
            raise ValueError("Incorrect language alternatives: " + path)
        locales[locale] += 1

def study_ids(payload):
    matches = re.findall(rb'<(?:section|tr) id=(?:"([^"]+)"|([^ >]+)) data-study>', payload)
    ids = {unescape((quoted or bare).decode()) for quoted, bare in matches}
    if len(ids) != len(matches):
        raise ValueError("Duplicate study fragment")
    verse_ids = re.findall(rb'<p class=(?:"verse"|verse) id=(?:"(v\d+)"|(v\d+))(?=[ >])', payload)
    ids.update((quoted or bare).decode() for quoted, bare in verse_ids)
    if len(verse_ids) != len(set(verse_ids)):
        raise ValueError("Duplicate verse fragment")
    return ids


def verify_archive(seen, locales):
    report = json.loads((root / "build/full-site-report.json").read_bytes())
    digest = hashlib.sha256()
    files, maps, directories = set(), set(), set()
    details = {}
    declared_maps = set()
    db_digests = {}
    manifests = {}
    size = 0
    with tarfile.open(root / "build/pages.tar", "r:") as archive:
        for member in archive:
            archive.members.clear()
            # tarfile normalizes the GNU-style root directory './' to '.'.
            if member.isdir() and member.name in (".", "./"):
                if directories or files or member.size or member.mode != 0o755:
                    raise ValueError("Invalid or duplicate root directory")
                directories.add("")
                continue
            if not member.name.startswith("./"):
                raise ValueError("Pages archive member must begin with './': " + member.name)
            path = member.name[2:].rstrip("/") if member.isdir() else member.name[2:]
            if any(part in ("", ".", "..") for part in path.split("/")) or path in files or path in directories:
                raise ValueError("Unexpected tar member: " + member.name)
            if path.rpartition("/")[0] not in directories:
                raise ValueError("Missing preceding parent directory: " + member.name)
            if member.isdir():
                if member.size or member.mode != 0o755:
                    raise ValueError("Invalid directory metadata: " + member.name)
                directories.add(path)
                continue
            if not member.isfile() or member.mode != 0o644:
                raise ValueError("Unexpected tar file type or mode: " + member.name)
            files.add(path)
            payload = archive.extractfile(member).read()
            digest.update(path.encode("utf8") + b"\x00" + str(len(payload)).encode("ascii") + b"\x00")
            digest.update(payload)
            size += len(payload)
            if path.endswith("/index.html") and (b" data-study>" in payload or "/Biblia/LXX/" in path):
                details[path[:-10]] = study_ids(payload)
            if path == "sitemap.xml":
                declared_maps = {relative(node.text) for node in ET.fromstring(payload).findall(f".//{sitemap}loc")}
            elif path.startswith("sitemap-") and path.endswith(".xml.gz"):
                maps.add(path)
                read_sitemap(payload, seen, locales)
            elif path in ("data/manifest.json", "data/literature-manifest.json"):
                manifests[path] = json.loads(payload)
            elif path in ("data/content.sqlite3.gz", "data/literature.sqlite3.gz"):
                with gzip.GzipFile(fileobj=io.BytesIO(payload)) as source:
                    db_digests[path] = hashlib.file_digest(source, "sha256").hexdigest()
    if size != report["siteBytes"] or len(files) != report["siteFiles"] or digest.hexdigest() != report["memberSha256"]:
        raise ValueError("Archived paths, byte counts or contents differ from the renderer's original payloads")
    if not maps or maps != declared_maps:
        raise ValueError("Sitemap index disagrees with included chunks")
    for filename, database in (("manifest.json", "content"), ("literature-manifest.json", "literature")):
        expected = json.loads((root / "build" / filename).read_bytes())
        if manifests.get("data/" + filename) != expected or db_digests.get(f"data/{database}.sqlite3.gz") != expected["sha256"]:
            raise ValueError(f"Archived {database} database or manifest differs from the local snapshot")
    return (lambda path: path + "index.html" in files), (lambda path: details.get(path, ()))

def verify(use_tar):
    locales = Counter()
    seen = set()
    if use_tar:
        exists, detail_ids = verify_archive(seen, locales)
    else:
        @lru_cache(maxsize=128)
        def detail_ids(path):
            return study_ids((dist / path / "index.html").read_bytes())

        exists = lambda path: (dist / path / "index.html").is_file()
        for node in ET.parse(dist / "sitemap.xml").findall(f".//{sitemap}loc"):
            read_sitemap((dist / relative(node.text)).read_bytes(), seen, locales)
    for path in seen:
        if not exists(path):
            raise FileNotFoundError(path)

    def check_target(target):
        if target in seen:
            return
        parent, marker, fragment = target.rpartition("/#")
        page = parent + "/"
        if not marker or page not in seen or fragment not in detail_ids(page):
            raise ValueError("Missing indexed page or study fragment: " + target)

    counts = Counter()
    with sqlite3.connect(f"file:{root / 'build/content.sqlite3'}?mode=ro", uri=True) as db:
        for kind, (pattern, query) in families.items():
            for row in db.execute(query):
                for locale in ("pl", "en"):
                    path = f"{locale}/{pattern.format(*row)}"
                    check_target(path)
                    counts[kind] += 1
    with sqlite3.connect(f"file:{root / 'build/literature.sqlite3'}?mode=ro", uri=True) as db:
        sections = ["Teksty/"]
        sections.extend(f"Teksty/{author}/" for (author,) in db.execute("SELECT author_id FROM authors"))
        sections.extend(f"Teksty/{author}/{work}/" for author, work in db.execute(
            "SELECT author_id,work_id FROM works WHERE legacy_work_id IS NULL"))
        for author, work, edition, division in db.execute("""
            SELECT d.author_id, d.work_id, d.edition_id, d.division_id
            FROM divisions d JOIN editions USING(author_id,work_id,edition_id) WHERE legacy=0
        """):
            work_path = f"Teksty/{author}/{work}/"
            edition_path = work_path + edition + "/"
            sections.extend((edition_path, edition_path + division + "/"))
        for author, work, edition, division, ref, number in db.execute("""
            SELECT p.author_id, p.work_id, p.edition_id, p.division_id, p.ref, COUNT(*)
            FROM passages p JOIN editions USING(author_id,work_id,edition_id), json_each(p.segments) s
            WHERE legacy=0 AND json_type(s.value, '$.note') IS NOT NULL GROUP BY p.rowid
        """):
            sections.extend(f"Teksty/{author}/{work}/{edition}/{division}/#note-{ref}-{i}" for i in range(1, number+1))
        for section in set(sections):
            for locale in ("pl", "en"):
                path = f"{locale}/{section}"
                check_target(path)
                counts["literature"] += 1
    if not seen or locales["pl"] != locales["en"]:
        raise ValueError("Unequal or absent locale coverage")
    print(json.dumps({"verifiedSitemapPages": len(seen), "coreRouteCounts": counts, "locales": locales}))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tar", action="store_true", help="Check build/pages.tar and its render digest")
    try:
        verify(parser.parse_args().tar)
    except (OSError, ValueError, ET.ParseError, tarfile.TarError) as error:
        sys.exit(str(error))
