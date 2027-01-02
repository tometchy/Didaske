# Septuagint (LXX), Greek — Brenton

Public-domain Greek Septuagint with Apocrypha, eBible.org edition grcbrent:
https://ebible.org/grcbrent/ (source and rights notice:
https://ebible.org/details.php?id=grcbrent).

The 52 unmodified XeTeX book files and CPR.tex are from
https://github.com/mrgreekgeek/Brenton-LXX-Latex-print-project/tree/d20e1156d0673b15872be587c2871761836cb930/grcbrent_xetex
(the included upstream-README.md is from the repository root at that commit).
The included CPR.tex dates the source files 13 December 2023; this is a pinned
historical snapshot, not a claim to have the latest eBible revision.
The original Greek text is public domain; upstream declares its formatting and
code CC0. Individual Git blob checksums and reference counts are in manifest.json.

The importer removes layout macros and collapses layout whitespace, preserving
Greek text and punctuation in numbered records. The 28,597 numbered records
become 28,281 numeric verse anchors; attached lettered records are retained
in source order with visible bracketed labels. Section titles remain in the raw files. The unnumbered Lamentations
introduction is rendered ahead of chapter 1 rather than as an invented verse. Native numbering (including Psalm 151, Greek Esther, and
combined Ezra–Nehemiah) is retained. The source's verse identifiers are not
a mapping to the Hebrew-text numbering; LXX owns a separate namespace and
does not participate in automatic cross-edition verse comparison.
