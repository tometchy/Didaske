# Septuagint (LXX), Greek — Swete

Source: [OpenLXX's published Swete source transcription](https://github.com/openlxx/openlxx.org/tree/f24676c4e5b61405d80d43e0ddad883b3d5c4014/data/sources/swete), commit `f24676c4e5b61405d80d43e0ddad883b3d5c4014`. This is the original source transcription, **not** OpenLXX's later independently edited Greek text in `data/text/`.

The main-text edition is Henry Barclay Swete, *The Old Testament in Greek According to the Septuagint*, Cambridge University Press:

- Volume I: fourth edition, 1909 (1925 reprint), [scan](https://archive.org/details/theoldtestamenti00unknuoft).
- Volume II: third edition, 1907, [scan](https://archive.org/details/oldtestamenting02swet).
- Volume III: fourth edition, 1912 (1930 reprint), [scan](https://archive.org/details/oldtestgreek00unknuoft).

The historical edition is public domain. The modern transcription and its data are [dedicated to the public domain under CC0 1.0](https://openlxx.org/data/#license) ([legal code](https://creativecommons.org/publicdomain/zero/1.0/legalcode)). OpenLXX's code/documentation carries its separate MIT-0 notice (included in `upstream-LICENSE`). No personal grant, commercial restriction or prohibition on redistribution applies to the CC0 data. Preserve provenance in GitHub, forks, web and downloadable databases, offline and store packages.

The upstream project transcribed the public-domain page scans using a documented agent-assisted multi-reading process with page-level provenance and recorded transcription decisions; it is not an independently certified error-free edition. See the included byte-identical `upstream-README.md`, `leaves.tsv`, `provenance.tsv`, `versification.tsv` and upstream per-page decision files for details. All 55 upstream numbered TSV files are included unchanged; `manifest.json` pins every Git blob and record count. Didaske does not correct any spelling, normalize characters, omit rows or supply text from another source. It imports the 29,389 source records individually, not a reconstruction from multiple editions. The source intentionally retains printed spelling, including printed misprints.

The upstream TSVs use common chapter/reference labels where Swete prints those equivalents. They can contain half-verses, lettered additions, joined ranges and non-monotonic references. The reader keeps the row text and exact source label separate (numeric route anchors are internal identifiers), rendering the source row order within the chosen common-numbered chapter. Cross-chapter transpositions remain in the byte-identical source and are grouped by their supplied chapter for chapter navigation. The source's Lamentations preface occurs in 1:1, and is not split off by Didaske. The text includes both Tobit witnesses and the Odes (the Prayer of Manasseh is Ode 8), Sirach's prologue and Psalms of Solomon. The upstream source chooses the Old Greek form of Daniel, Susanna and Bel; it does not transcribe the alternate Theodotion text. No attempt is made to add that text from elsewhere.

LXX remains a separate reference namespace; textual equivalence with other editions is not inferred. Joshua 20 in this edition has verses 1–3 and 7–9, reflecting the shorter Greek textual tradition. Gaps and transposed references are preserved, not repaired.

## Source qualification

The owner's instruction in PR #144 rules out local emendations. The previous Brenton XeTeX transcription contained the misspellings reported by Vortex; the official eBible update dated 2026-12-19 still had several of them. The independent Amicarelli/Wong Swete word database also contained `βσαιλεῖ`; First1KGreek's Ecclesiastes directory lacks the Greek text. The Orthodox Media Network eBible release contained `καταπραυ±νει`. None of these was adopted or patched.

The selected source was checked across all files against the pinned upstream blob inventory and searched for the characteristic malformed tokens from the previous review (including `ἑπτκόσια`, `Κυροίυ`, `Κυπίυο`, `σωρήρ`, `βσαιλεῖ`, `ἀδφή`, `ἐμβατεῦσααι`, `ὠργίσθηθυμῷ`, `αὐψῷ`, `γἱοὶ` and `±`); none was present. Genesis 5:10, 24:31, 3 Kingdoms 4:27, and Isaiah 29:15/45:15 have the upstream Swete readings, not locally emended Brenton readings. This check is not a guarantee of absolute textual accuracy; any future verified transcription flaw must be reported upstream or resolved by replacing the edition, not silently fixed locally.


### Printed readings verified against scans

- Proverbs 1:16: [Swete, vol. II, p. 417](https://archive.org/details/oldtestamenting02swet/page/n436/mode/1up)
  prints 1:15 followed by 1:17 in the main text (B); verse 16 appears only
  in the apparatus as an addition in other witnesses. The native chapter is
  intentionally sparse. Its later verse numbers are not renumbered.
- 2 Maccabees 4:19 and 9:13: [vol. III, p. 672](https://archive.org/details/oldtestgreek00unknuoft/page/n695/mode/1up)
  and [p. 687](https://archive.org/details/oldtestgreek00unknuoft/page/n710/mode/1up)
  both print `μιερὸς` in the main text (A); the apparatus explicitly lists
  `μιαρος` in witness V. The transcription preserves the printed reading,
  not a locally normalized alternative.

Both findings were checked visually against the actual printed pages after
the second Vortex review; neither indicates a dropped or mistranscribed
source record. No Greek data file has been changed.
