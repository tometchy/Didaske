"""Attested TR word families from explicitly identified lexical components and roots."""
import csv
import gzip
import hashlib
import re
import xml.etree.ElementTree as ET

STRONGS_SHA256 = "91474213b208a4e487d35f85c10e5c90737acc69082dad15dec5431406003545"


def derivations(xml):
    # Only complete, affirmative derivations with Greek references. In particular
    # a comparison, a shared ancestor and a presumed derivative are not parts.
    for entry in ET.fromstring(xml).iterfind("entries/entry"):
        note = entry.find("strongs_derivation")
        if note is None or not len(note):
            continue
        if any(c.tag != "strongsref" or c.get("language") != "GREEK" for c in note):
            continue
        pattern = (note.text or "") + "".join("#" + (c.tail or "") for c in note)
        pattern = " ".join(pattern.split())
        parts = [int(c.attrib["strongs"]) for c in note]
        if re.fullmatch(r"(?:adverb |middle voice )?from #;", pattern):
            pass
        elif re.fullmatch(r"(?:middle voice )?from (?:a compound of )?# and (?:the middle voice of )?#;", pattern):
            pass
        elif parts[0] == 1 and re.fullmatch(r"from # \(as (?:a )?negative particle\) and #;", pattern):
            # G1 also names the letter alpha and a connective in this dictionary.
            parts[0] = "negative"
        else:
            continue
        if 1 not in parts:
            yield int(entry.attrib["strongs"]), parts


# Conflicting references in the pinned edition. Do not silently substitute
# guessed numbers (e.g. G1232 cites G1123 "written" and G1311 cites G1225).
EXCLUDED = {68, 86, 1188, 1232, 1311, 2251, 2974, 3329, 3489, 3828, 3929, 4101, 4731, 4787}


def load_families(db, repo):
    directory = repo / "input-raw/greek-families"
    with gzip.open(directory / "strongsgreek.xml.gz") as stream:
        xml = stream.read()
    if hashlib.sha256(xml).hexdigest() != STRONGS_SHA256:
        raise ValueError("Unexpected Strong's Greek Dictionary XML revision")

    # Each link must land on an actual occurrence. Keep one stable example in
    # canonical passage order. A family never expands to all token occurrences.
    db.execute("""
        INSERT INTO greek_examples
        SELECT strong,book_id,chapter,verse,position FROM (
          SELECT strong,book_id,t.chapter,t.verse,t.position, row_number() OVER (
            PARTITION BY strong ORDER BY b.position,t.chapter,t.verse,t.position
          ) AS n
          FROM strong_tokens t JOIN books b USING(book_id) WHERE strong>0
        ) WHERE n=1""")
    lemmas = dict(db.execute("SELECT DISTINCT strong,lemma FROM strong_tokens WHERE strong>0"))
    families = {}
    members = []
    for strong, parts in derivations(xml):
        if strong in EXCLUDED or strong not in lemmas:
            continue
        if any(p != "negative" and p not in lemmas for p in parts):
            continue
        for index, part in enumerate(parts):
            if part == "negative":
                key = "negative"
                families[key] = ("prefix", "ἀ- / ἀν-", "zaprzeczenie", "negation")
            else:
                key = f"G{part}"
                if key not in families:
                    families[key] = ("lexeme", lemmas[part], None, None)
                    members.append((part, key, "head", 0))
            members.append((strong, key, "base" if len(parts) == 1 else "component", index))

    # Root membership is curated separately. Never infer a root from spelling
    # or by following a chain of historical dictionary references.
    with (directory / "roots.tsv").open(encoding="utf-8") as stream:
        for row in csv.DictReader(stream, delimiter="\t"):
            key = row["id"]
            if not re.fullmatch("[a-z]+", key) or key in families:
                raise ValueError(f"Invalid Greek root identifier {key}")
            families[key] = ("root", row["root"], row["pl"], row["en"])
            for index, strong in enumerate(row["strong"].split()):
                members.append((int(strong), key, "root", index))

    db.executemany("INSERT INTO greek_families VALUES (?,?,?,?,?)",
                   ((key, *row) for key, row in families.items()))
    db.executemany("INSERT INTO greek_family_members VALUES (?,?,?,?)", members)
    db.execute("""INSERT INTO greek_form_lemmas
        SELECT DISTINCT form_key,strong FROM strong_tokens
        WHERE strong IN (SELECT strong FROM greek_family_members)""")
