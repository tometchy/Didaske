# Swete, *The Old Testament in Greek* — our transcription

Our own transcription of the main text of H. B. Swete's edition of the
Septuagint, made directly from public-domain page scans. No third-party digital
text is a source of any character here.

Status: in production. `make gsb/swete/status BOOK=gen` shows which leaves
are done. The procedure is `.claude/skills/gsb-transcribe/SKILL.md`.

## Files

| File | What |
|---|---|
| `pages/<book>/v<vol>-<leaf>.txt` | The transcription itself, one file per scan leaf: one printed line per text line (see *Page format*). The source of truth. |
| `pages/<book>/v<vol>-<leaf>.decisions.tsv` | That leaf's decision log (same columns as `decisions.tsv`). |
| `leaves.tsv` | Each book's volume, scan and leaf range (`step` 2 for Daniel's facing texts). |
| `NN-<id>.tsv` | One row per verse (`chapter<TAB>verse<TAB>text`) in the **common** numbering (English chapter division), in Swete's printed order, generated. `verse` is a number, a half verse (`48a`), or several common verses Swete prints as one (`4-5`, `34,36b`). |
| `versification.tsv` | Our own map (CC0) from the Hebrew chapter division Swete's parenthesized numbers follow to the English one, applied by `merge`: `book`, `from` and `to` (a Hebrew `c:v` range within one chapter), `english` (the English `c:v` of `from`). Only the known chapter-boundary differences of the books we have. A lettered section's range with a lettered `english` (`esth A:1 A:17 1:1a`) becomes our lettered verses after that verse: 1:1a ... 1:1z, then 1:1aa, 1:1bb ... |
| `english.tsv` | Our own map (CC0) from Swete's own numbers (`verses.swete_ref`) to the traditional English Bible chapter and verse, for the books whose refs are not the English numbering, read by `make gsb/db` into `verses.english_ref`: `book`, `from` and `to` (Swete's `c:v`, or a lettered section's `A:1`), `english` (`<slug>.<chapter>.<verse>` of `from`, the slug as `books.slug`, so `nehemiah.1.1`; chapter and verse shift alike through the range) or empty where English Bibles have no such verse. A verse outside every range has its own ref's numbers. Psalms: LXX 9 = Heb 9-10, 10-112 = 11-113, 113 = 114-115, 114-115 = 116, 116-145 = 117-146, 146-147 = 147, 151 none; a title Swete numbers as its own verse (`{T}` lines alone in his verse 1, or 1-2 in Ps 50, 51, 53, 59) has none, so his verse n is English n-1 (n-2) there. 2 Esdras 1-10 = Ezra, 11-23 = Nehemiah 1-13. The Epistle of Jeremiah 1-72 = English Baruch 6:2-73 (`bar.6.2`). The Odes have none (one row, 1:1-14:46). Esther's additions and Daniel 3:24-97 as below. |
| `decisions.tsv` | All decision logs, generated: every token where the readings disagreed or a mandatory check applied, the readings, what was chosen and why. |
| `provenance.tsv` | Per book and Swete chapter: scan, leaves, printed pages, dates, method versions; generated. |

Every leaf's files are written only by the agent working on that leaf, so many
can work at once. The generated files come from the done leaves only, from each
book's first leaf up to the first leaf not yet done:

```sh
make gsb/swete/merge   # npm run gsb:swete -- merge
```

## Scans and why they are public domain

| Vol. | Contents | archive.org identifier | Edition |
|---|---|---|---|
| I | Genesis – 4 Kingdoms | `theoldtestamenti00unknuoft` | 4th ed. 1909, reprinted 1925 |
| II | 1 Chronicles – Tobit | `oldtestamenting02swet` | 3rd ed. 1907 |
| III | Hosea – 4 Maccabees (incl. Daniel) | `oldtestgreek00unknuoft` | 4th ed. 1912, reprinted 1930 |

All three were published in 1930 or earlier, so they are in the public domain in
the United States. Swete died in 1917, so the edition is also out of copyright
wherever the term is life plus 70 (or even 100) years. The scans are
mechanical reproductions and add no copyright. We record only identifiers and
leaf numbers here; the images and OCR layers stay out of the repo
(`npm run gsb:swete:fetch --` puts them in `~/.cache/gsb-swete`).

## Transcription conventions

- **Main text only.** Running heads, the critical apparatus (transcribed apart: *The apparatus* below), marginal chapter
  and verse numbers and the marginal manuscript sigla are left out.
- **Spelling, accents, breathings, iota subscripts and capitals exactly as
  printed**, including Swete's habits: the acute before a capitalized
  quotation (`εἶπεν ὁ θεός Γενηθήτω`), unaccented capitals in the chapter-opening
  words (`ΕΝ ΑΡΧΗ`, `ΕΠΙ`, `ΕΝ`), lowercase after a period, and misprints
  (`ἐσθόντων`, Dan. Th. 1:13; `Ἑιὼχ`, Gen 5:19). Nothing is normalized.
- **Characters** (UTF-8, NFC): ano teleia `·` (U+00B7, what NFC makes of
  U+0387), question mark `;` (U+003B, likewise from U+037E), elision mark `᾽`
  (U+1FBD, e.g. `καθ᾽`), the keraia of a letter numeral `ʹ` (U+02B9, what NFC
  makes of U+0374 GREEK NUMERAL SIGN; allowed only right after the letters:
  `ιβʹ` = 12, Exod 15:27), and the lower keraia of thousands `͵` (U+0375,
  right before its letter: `͵α` = 1000, 2 Esdras 2:37; Swete's stigma prints
  as `ς`, `͵αςʹ` = 1006, 2 Esdras 17:41).
- **Square brackets are kept.** In Genesis Swete prints the text of Codex
  Alexandrinus and brackets the letters that have perished in it
  (apparatus: "quae uncis incl sunt perier in A"), e.g. `πετόμεν[α]`. Brackets
  can split a word (`κτ[ήνη`) or span verses.
- **`¶` and `§` are kept in `pages/` and dropped from the verse tables.** They
  mark where a fragmentary witness named in the margin stops or resumes; they
  are apparatus, not text.
- **Hyphenated line breaks** are joined in the tables (`Γενη-` + `θήτω` →
  `Γενηθήτω`), also across a page break; `pages/` keeps the printed lines.
- **Paragraphs and poetry** are recorded in `pages/` (`{P}`, `{S}`) and not in
  the tables.
- **Verse numbers.** The tables use the **common** numbering: where Swete's own
  numbering differs he prints the common number in parentheses in the margin,
  e.g. `(25)(II)` and `(1)(III)` beside his III 1. The page files keep Swete's
  own superscript numbers (`{C3}{1}`) and record the common one beside them
  (`{=2:25}`, `{=3:1}`). So far: Swete's Gen 3:1 = common 2:25 + 3:1, Swete's
  Gen 6:1 = common 5:32 + 6:1. Daniel 1 has no parenthesized numbers in either
  text. `provenance.tsv` counts Swete's chapters.
- **Where the Septuagint orders or divides verses differently**, the table
  follows Swete's print, not numerical order, and each common verse appears
  once:
  - *Transposed verses*: Gen 35:21 stands before 35:16 (leaf 99: Swete prints
    `(21) 16`, then `(16)`, then `(22) 21`), so the table runs 35:15, 35:21,
    35:16, 35:17, ... 35:20, 35:22.
  - *Half verses*: Swete's margin divides Gen 31:48, 31:52 and 31:50 into
    `a`/`b` parts printed apart (leaf 92: `(48 a)`, `(51)`, `(52 a)`, `(48 b)`,
    `(50 a)`, `52 b`); the table has verses `48a`, `47`, `51`, `52a`, `48b`, `49`,
    `50a`, `52b` in that order. No `50b` is printed.
  - *A gap in Swete's own numbers*: he has no 31:51 (his 48 is common 51); the
    page file marks the printed skip as `{52!}`.
  - *Swete's own numbers printed out of order*: Num 6 runs 23, 27, 24, 25, 26
    (leaf 300: verse 27 stands before the blessing) and Num 10 runs 33, 35, 36,
    34 (leaf 310), with no parentheses. Every number that breaks the sequence
    is marked (`{27!}`, `{24!}`; `{35!}`, `{34!}`); the table keeps the printed
    order (6:23, 6:27, 6:24, ...; 10:33, 10:35, 10:36, 10:34).
  - *Numbers in the text*: a parenthesized common number printed inside a line
    (Gen 15:21, 19:4, 22:4, 22:16, 23:5–6, 23:14–15, 24:19, 24:25–26, 31:54,
    47:6) is a `{=c:v}` at that point. At Gen 49:24 (leaf 132) Swete prints
    `(24)` before παρὰ θεοῦ τοῦ πατρός σου, four lines after his own 24: a
    misprint for `(25)`, encoded `{=49:25}`, with the printed form in a comment
    in the page file and a flag row in its decisions.
  - *One Swete verse for several common verses*: the margin prints `(4, 5)`,
    `(19-22)`, `(34, 36)` (Exod 37-38, 40:30-31). The page file writes it as
    printed, `{=37:4-5}`, `{=37:19-22}`, `{=36:34,36}` (ascending); the table
    has one row with verse `4-5`, and each verse in it counts as given.
  - *A common number printed twice* (Exod 25:34, 36:36, 38:20, 39:1, 39:40):
    the two places get the half-verse letters `a` and `b` (`{=25:34a}`,
    `{=25:34b}`; inside a list, `{=36:34,36b}`). These letters are ours, not
    Swete's; the page file says so in a `#` comment.
  - *A Swete verse with no parenthesized number inside a stretch where the
    numbering differs* (Exod 35:13-14, 36:8, 36:26 and others in 35-40): it
    has no counterpart of its own, so it runs on with the common verse before
    it (`{13}{=35:17}`), with a `#` comment and a flag row; left alone it
    would fall back to Swete's own number and clash or mislead. `status`
    warns when such a verse lands in another chapter than the common verse
    before it.
  - *Hebrew and English chapter division*: Swete's parenthesized numbers
    follow the Hebrew. His Gen 31:55 is `(32:1)` and his chapter 32 runs one
    behind; his Exod 8:1-4 is `(7:26-29)` and 8:5-32 is `(8:1-28)`; his
    Exod 22:1 is `(21:37)` and 22:2-31 is `(22:1-30)`. His Lev 6:1-7 is
    `(5:20-26)`, 6:8-30 is `(6:1-23)`, 6:31-40 is `(7:1-10)` and 7:1-28 is
    `(7:11-38)` (Hebrew and English agree on chapter 7). His Num 16:36-50 is
    `(17:1-15)` and 17:1-13 is `(17:16-28)`; his Num 30:1-17 is the Hebrew
    numbering as his own (Hebrew 30:1 = English 29:40, 30:2-17 = 30:1-16); his
    Num 26:1 opens with `(19)`, Hebrew 25:19, which English counts as the
    start of 26:1, so `merge` joins the two rows. His Deut 12:32 is
    `(13:1)` and 13:1-18 `(13:2-19)`; 22:30 is `(23:1)` and 23:1-24 `(23:2-26)`
    (he has no counterpart of English 23:2 and 23:12, and prints 23:25 before
    23:24); his 29:1 is `(28:69)` and 29:2-29 `(29:1-28)`. In Deut 5 his
    `(17)`, with a brace over the four short commandments, and `(18)`-`(30)`
    beside his 21-33 are the Hebrew count; English splits Hebrew 5:17 into four
    verses and so equals Swete's own 17-33, and those markers stay out of the
    page files (a comment records them) except that his 17 (adultery) and 18
    (murder) carry our own `{=5:18}` and `{=5:17}`, as he numbers Exod 20:13-15.
    The page files keep
    the printed (Hebrew) numbers; `merge` converts them to the English
    division with `versification.tsv`, so the tables have Genesis 31 with 55
    verses and 32 with 32, Exodus 8 with 32 and 22 with 31, Leviticus 5 with 19
    and 6 with 30, Numbers 16 with 50, 25 with 18, 29 with 40 and 30 with 16,
    Deuteronomy 12 with 32, 22 with 30 and 29 with 29, and verse anchors match the English Bibles.
  - *1 Kingdoms*: his 20:43 is `(21:1)` and his 21:1-15 `(21:2-16)` (Hebrew;
    English 20:42 = Hebrew 20:42 + 21:1, so `merge` joins them); his own 24:1-23
    are Hebrew with no parentheses (24:1 = English 23:29). At 2:10 the margin
    prints 10, his own lettered `10 a` and `10 b` (Greek-only lines), then
    `(10 b)`: the page file has `{10}{=2:10a}` and his 10a/10b run on with
    common 2:10a, so the table has 2:10a and 2:10b. Where his verse starts a few
    words before a parenthesized number of the same verse (2:11, 11:1, 19:2,
    19:11, 20:38, 25:16) the words before it run on with the previous common
    verse (`{1}{=10:27}`). Chapter 18 opens at his verse 6 (`{C18}{6!}`) and
    13 at 2 (`{C13}{2!}`); Codex B lacks 13:1, 17:12-31, 41, 50, 55-58, 18:1-5,
    10-11, 17-19, 30. The unnumbered lines after 31:13 (καὶ ἐγένετο μετὰ τὸ
    ἀποθανεῖν Σαούλ ...) stay in 31:13 as printed.
    His 2 Kgdms 18:33 is `(XIX)(1)` and 19:1-43 is `(2)`-`(44)` (Hebrew 19:1 =
    English 18:33, 19:2-44 = 19:1-43), so 2 Kingdoms 18 has 33 verses and 19 has 43.
  - *3 Kingdoms*: a bare parenthesized number belongs to the Hebrew chapter of
    the last parenthesized Roman numeral printed (`20 (7) (V)`, then `21 (8)`
    = 5:8), until Swete's own chapter changes (`V (15) 1` = 5:15). Hebrew 5:1-14
    (in his 4:20-30 and 10:30) are English 4:21-34 and Hebrew 5:15-32 (his
    5:1-6:3) English 5:1-18; his own 22:1-54 are Hebrew (22:44 joins English
    22:43, 22:45-54 = 22:44-53). His XX is `(XXI)` and XXI is `(XX)`, printed
    once each with no parenthesized verse numbers: every verse carries our own
    `{=21:n}` / `{=20:n}`, so the table has Hebrew/English 21 before 20. His own
    lettered supplements (2:35a-o, 2:46a-l, 8:53a, 12:24a-z, 16:28a-h; no j,
    v, w) are `{35a}` etc. Halves with our letters where Swete prints a number
    twice: 7:1a/b (his 7:38, 7:50), 9:17a/b (`(17)` at 4:33, `(17 b-19)` at
    10:23, `{=9:17b-19}`), 11:1a/b (his XI 1 has no parenthesis; the in-text
    `(1)` follows), 11:3a/b, 11:25a/b. Common verses with no number printed
    (lacking in B, or only in the lettered supplements): 4:20, 5:5-6, 6:11-13, 6:32, 7:22, 7:31, 8:12-13, 9:23-25,
    11:39, 12:2, 12:17, 13:27, 14:1-20, 15:6, 15:32, 21:11-12, 22:47-50.
  - *4 Kingdoms*: his 11:21 is `21 (1) (XII)` and his 12:1-21 are `(2)`-`(22)`
    (leaf 800; Hebrew 12:1 = English 11:21, 12:2-22 = 12:1-21). His own
    lettered 1:18a-d (Greek-only) stay `{18a}`-`{18d}`. In-text numbers: `(4)`
    before his 1:4, `(6)` before his 4:6 and `(3)` before his 25:3 start the
    common verse there; at 15:19 his 19 stands three words before `(19)`, so
    those words run on with 15:18; at 25:10 only `(10)` is printed (no own 10,
    `{11!}` follows).
  - *A Swete number printed twice in a chapter*: 2 Kgdms 23 prints 29, then 31
    (no 30: apparatus "30 om B"), and after 39 prints 30 and 31 again (leaves
    697-698). Encoded `{31!}{=23:31a}` ... `{30!}` ... `{31!!}{=23:31b}`; the
    letters are ours, and the table runs 23:29, 31a, 32, ... 39, 30, 31b.
- **Esther's Greek additions** (leaves v2 775-800). Swete prints the six
  additions where they stand in the Greek, each numbered in the margin by a
  letter and its own verses (`A 1` ... `A 17`, `B 1` ..., to `F 11`), with the
  Vulgate chapter and verse in parentheses beside them (`(XI) (2) A 1`,
  `(XIII) (8) C 1`). The page files mark a section `{CA}{1}` and Swete's
  own verse numbers inside it (his `A:1` stays `verses.swete_ref`);
  `versification.tsv` makes them our lettered verses after the verse they
  follow (owner, 2026-12-01, #67), in printed order: A = 1:1a-1:1q (printed
  before 1:1), B = 3:13a-g, C = 4:17a-z, 4:17aa-dd, D = 5:1a-p, E =
  8:12a-x, F = 10:3a-k (`esth.1.1a`, page anchor `#esther-1-1a`). Where an
  addition ends inside a chapter Swete reprints that chapter's numeral
  (`III 14` after B 7): `{C3}{14}` resumes chapter 3. D takes the place of
  5:1-2, so chapter 5 opens at `{C5}{3!}`. The numbered chapters use
  Swete's own (= English) numbers; verses the Greek lacks stay absent. The
  Vulgate numbers are not markers: a `#` comment line above the printed
  line records each margin entry with a Roman numeral and any parenthesized
  number that does not run on by one with Swete's own (the others go
  verse for verse with his). They are the additions' English numbers,
  10:4-16:24, in `english.tsv`, as Swete prints them (owner, 2026-12-01):
  D is the Vulgate's `(XV) (4)`, 15:4-19, not the KJV Apocrypha's 15:1-16.
  `books.tsv` counts Esther's 10 chapters.
- **Psalms** (leaves v2 233-435). Each psalm is a chapter with Swete's own,
  Septuagint, number (`{C9}` ... `{C151}`); the Greek-numeral heading above
  a psalm (`Γʹ`, `ΡΙΓʹ`) and the Roman numeral in the margin are not text.
  Every text line is a verse line with its printed depth: `{S}` starts at
  the poetry's left edge (most numbered verses), `{S1}` is indented one step
  (most second stichs; some numbered verses), `{S2}` is set a further step
  in (mostly the turned-over end of a long line above; decided by depth
  alone, as is a `διάψαλμα.` standing deep on a line of its own). The
  superscription (small type, unnumbered) is text: every line of it starts
  `{T}`, and the first `{T}` after `{Cn}` is verse 1 of the psalm. Swete's
  first number after a title is 2 (Ps 3: the title is verse 1) or a margin
  1 (Ps 14, 113, 151: the title runs on into his verse 1, one row); a
  number printed inside a title stays where it stands (Ps 17:
  `{T}{2}καὶ εἶπεν·`, then verse 2's full-size lines). Order
  on a line: `{Cn}`, then `{S}`/`{S1}`/`{S2}`/`{T}`, then `{n}`. διάψαλμα
  is text, a word at the end of its line (`... αὐτοῦ. διάψαλμα.`); ᾠδὴ
  διαψάλματος (Ps 9:17) likewise. Psalm 118 has no letter headings in the
  text (the Hebrew letters are in the apparatus only); its sections are
  separated by space, which is not marked. **Hebrew numbers**: from Psalm
  10 Swete prints the Hebrew psalm number in parentheses beside the Roman
  (`XIV (XV)`), and where the verse division differs the Hebrew verse
  numbers in parentheses in the margin (`(X) (1) 22` in Ps 9, `9 (1) (CXV)`
  in Ps 113) or in the text (`δικαία (11)ἡ βοήθεια`, Ps 7:11; `(9)Ἁλληλουιά`,
  Ps 113:1). In Psalms these are **not** `{=c:v}` markers: the tables keep
  Swete's own (Septuagint) psalm and verse numbers, and each parenthesized
  number is recorded as printed in a `#` comment line directly above its
  printed line (`# margin: XIV (XV)`, `# margin: (X) (1) 22`,
  `# in-text: (11) before ἡ βοήθειά`) for a later conversion to English
  anchors (`ursinia-vff.10`). Swete prints no 43:8, 54:6, 63:3, 115:5,
  117:4, 118:51, 135:23 (lacking in B; `{n!}` after the gap). The
  colophon of Book II, Ps 71:20 (Ἐξέλιπον οἱ ὕμνοι Δαυείδ ...), is set
  centered: `{S2}{20}`. Book headings (`II` above Ps 41, `III` above
  Ps 72) are not text. Swete prints Ἁλληλουιά with a rough breathing.
- **Proverbs** (leaves v2 436-499) is set wholly as verse lines with the
  Psalms depth markers (`{S}`, `{S1}`, `{S2}`; no `{T}`, no `{P}`); some
  numbered verses stand at the `{S1}` depth. Its extra couplets are Swete's
  own lettered verses (`{8a}`; at 6:8c the superscript prints only `8`).
  Parenthesized numbers are ordinary `{=c:v}` markers with a `# margin:` /
  `# in-text:` comment; the chapter is the parenthesized Roman numeral
  printed with or before them. In the last third Swete keeps his own running
  numbers (his 24 runs to 77, his 29 to 49) with the Hebrew in parentheses:
  his 24:24-37 = 30:1-14, 24:38-49 = 24:23-34, 24:50-68 = 30:15-33,
  24:69-77 = 31:1-9, chapters 25-29 as numbered, 29:28-49 = 31:10-31 (31:26
  before 31:25, as printed). Earlier parenthesized stretches: 15:30-16:9
  (leaf 466), 19:3-29 and 20:10-30 (leaves 472-475), in-text 17:19-20 (leaf
  470: also Swete's own 19-20, so `{=17:19a}`/`{=17:19b}`, letters ours),
  22:18 and 23:8 in the text. Hebrew = English in Proverbs, so there are no
  `versification.tsv` rows.
- **Ecclesiastes and Song of Songs** (leaves v2 500-538) are set wholly as
  verse lines with the Psalms depth markers (`{S}`, `{S1}`, `{S2}`; no `{T}`).
  Unlike Psalms, their parenthesized numbers are ordinary `{=c:v}` markers
  (with a `# margin:` / `# in-text:` comment above the line), converted by
  `versification.tsv`. *Ecclesiastes*: Swete's own 4:17 and 5:1-19 are the
  Hebrew numbers, printed without parentheses (English 5:1, 5:2-20). From
  Swete 7:1 to 7:30 his own numbers run one ahead of the Hebrew/English ones,
  printed in parentheses (`VII 1` = end of 6:11, `(VI) (12)`, `(VII) (1) 2`
  ... `30 (29)`, `(1) (VIII)` before his VIII 1); further in-text numbers at
  1:17 (`(17)`, leaf 502), 8:3, 9:1-2 and 12:10 (`¹⁰πολλὰ ⁽¹⁰⁾ἐζήτησεν`):
  words before an in-text number run on with the previous common verse. At
  7:24 (leaf 515) the in-text number prints `(25)` with the margin `(24)` on
  the same line and `(25)` beside his 26: a misprint for `(24)`, encoded
  `{=7:24}` with a comment and a flag row. *Song*: in-text `(14)` at 2:14;
  his 5:1 begins inside common 4:16 (in-text `(1)` before Εἰσῆλθον); his
  5:17 is `(1) (VI)`, his chapter 6 runs one behind (`1 (2) VI` ... `11 (12)`),
  his 6:12 is `(VII) (1)` (Hebrew 7:1 = English 6:13; his `VII 1` Τί ὄψεσθε
  continues it), in-text `(2)` before Ὡραιώθησαν, then `2 (3)` ... `13 (14)`
  (Hebrew 7:2-14 = English 7:1-13). So the tables have Ecclesiastes 4 with 16
  and 5 with 20 verses and Song 6 with 13 and 7 with 13, all chapters equal to
  the English count.
- **Job** (leaves v2 539-623) is set wholly as verse lines, the narrative of
  chapters 1-2 and 42 included, with the Psalms depth markers (`{S}`, `{S1}`,
  `{S2}`; no `{T}`, no `{P}`). Parenthesized numbers are ordinary `{=c:v}`
  markers with a `# margin:` / `# in-text:` comment. Swete numbers every
  common verse even where Codex B lacks lines; his only gap is 35:3 (`{4!}`).
  His own lettered verses: 2:9a-d, 19:4a, 36:28a-b, 42:17a-e. At 2:9 he prints
  9, his 9a-9d, then 9 again: as at 1 Kgdms 2:10, his first 9 is common 2:9a,
  his 9a-9d run on with it, and the second 9 (`{9!!}`) is 2:9b (letters ours).
  Differences from the common numbering, all printed in parentheses: 10:22
  in the text with no own 22; in-text numbers a few words from his own at
  12:6, 15:32, 24:13, 32:1 (his 32:1 begins with the end of 31:40), 34:18,
  36:4-5, 37:23, 39:28 (words before an in-text number run on with the
  previous common verse); his 16:6-23 are (16:5-22), and his unparenthesized
  16:5 runs on with 16:4; his 23:14 and 23:15 are (15) and (14), printed in
  that order; his 39:31-35 are `(1) (XL)`-(5), his 40:1-27 are (40:6-32), his
  41:1-25 are 41:1 and (41:2-26) with an in-text (2). Hebrew 40:25-32 and
  41:1-26 are English 41:1-8 and 41:9-34 (`versification.tsv`).
- **The Twelve Prophets** (leaves v3 25-124, Hosea to Malachi) are set as
  prose (`{P}` at indented paragraph starts; a chapter opening mid-line gets
  none), except Jonah's prayer (2:3-10) and Habakkuk 3:2-19, set as verse
  lines and marked `{S}` on every line, whatever its depth (no Psalms depth
  markers); Habakkuk's title line 3:1 is prose, and a `διάψαλμα.` on a line of
  its own is its own `{S}` line. Parenthesized numbers are `{=c:v}` markers
  with a `# margin:` / `# in-text:` comment, written as printed (Hebrew) and
  converted by `versification.tsv`; words before an in-text number run on
  with the previous common verse. *Hosea*: his 1:10-11 = `(1)(II)`-`(2)`,
  2:1-23 = `(3)`-`(25)`; 6:11 in-text `(11)`; his XI 1 begins with the end
  of 10:15 (`{C11}{1}{=10:15}`), common 11:1 at the margin `(1)`; his 11:12
  = `(1)(XII)`, 12:1-14 = `(2)`-`(15)`; his own 14:1-10 are the Hebrew
  numbers, printed without parentheses (English 13:16, 14:1-9). *Amos*:
  in-text `(1)` before Οὕτως, five words before his VIII 1. *Micah*: his 5:1
  = `V (14) 1`, 5:2-15 = `(1)`-`(14)` (no parenthesized Roman numeral printed;
  the chapters are ours, from context). *Joel*: his 2:28-32 = `(1)(III)`-`(5)`;
  his III is `III (IV)` with no parenthesized verse numbers, so every verse
  of it carries our own `{=4:n}` (as 3 Kgdms XX (XXI)). *Jonah*: his own
  numbers are the Hebrew (II 1 = English 1:17), no parentheses. *Nahum*: his
  1:15 = `(1)(II)` and his unparenthesized II 1 runs on with it (one row).
  *Habakkuk*: in-text `(11)` at 3:11. *Zephaniah*: his III 1 = `(15)` (2:15)
  and his 3:2 holds common 3:1 and, from an in-text `(2)`, 3:2 (Hebrew =
  English). *Haggai*: his II 1 = `II (15)` (1:15) with common 2:1 at the
  margin and in-text `(1)` (Hebrew = English). *Zechariah*: his 1:18-21 = `(II) (1)`-`(4)`, his II 1-13 =
  `(5)`-`(17)`; 2:10-13 on leaf 101 are set as an indented prose block, not
  marked. *Malachi*: in-text `(7)` at
  3:7; his IV 1-6 = `(III 19)`-`(24)`, printed in the order 19, 20, 21, 23,
  24, 22 (the Greek puts English 4:4 after 4:5-6), so the table runs 4:1-3,
  4:5, 4:6, 4:4.
- **Isaiah** (leaves v3 125-246) is set as prose throughout, the songs and
  Hezekiah's prayer (38:10-20) included: `{P}` at indented lines (a chapter
  opening mid-line or flush gets none; the centered second line of a heading
  gets none), no `{S}`. The oracle headings on a centered line of their own
  (`Τὸ ῥῆμα τὸ κατὰ τῆς Μωαβείτιδος.` 15:1, `Ὅρασις Αἰγύπτου.` 19:1,
  `Τὸ ὅραμα τῆς ἐρήμου` 21:1, `Τὸ ὅραμα τῆς Ἰδουμαίας` 21:11, 17:1, 22:1,
  23:1, 30:6) have the Roman numeral beside them but Swete's superscript on
  the next line: the markers are put at the start of the heading line, so the
  heading belongs to the verse it introduces as in the common numbering
  (`{P}{C19}{1}Ὅρασις Αἰγύπτου.`), with a `#` comment saying where the
  superscript stands and a flag row (one rule for Isaiah and Jeremiah: owner
  ruling 2026-12-07, #68);
  13:1 and 38:9 have the superscript on the heading line itself. Swete lacks
  2:22, 38:15 (`{16!}`) and 56:12. Parenthesized numbers (`{=c:v}`, with a
  `# margin:` / `# in-text:` comment): in-text `(27)` before Σειών at 1:27;
  his IX 1 = `1 (23) IX`, IX 2-21 = `(1)`-`(20)` (Hebrew; his own numbers are
  the English); in-text `(29)` at 10:29, so the words after his superscript
  29 run on with 10:28; in-text `(16)` at 24:16 (his 16 begins with the end
  of 24:15); his LXIV 2-12 = `(1)`-`(11)` (Hebrew). His LXIV 1, printed with
  no parenthesis, is the second half of Hebrew 63:19 (English 64:1): it
  carries our own `{=63:20}` (Hebrew has no 63:20), which `versification.tsv`
  maps to English 64:1, so the table has English 63 with 19 verses and 64
  with 12.
- **Jeremiah** (leaves v3 247-373; leaf 374, p. 350, is Swete's table
  *Collatio capitum Ieremiae*, not transcribed) is set as prose (`{P}` at
  indented paragraph starts; `{S}` only where lines are set as verse). The
  short centered oracle titles (`Τῇ Ἰδουμαίᾳ.`, `Τῇ Κηδὰρ βασιλίσσῃ ...`) are
  text: an ordinary line (or two) with the verse marker at the start of the
  title line, the indented line after it `{P}`. Where Swete's superscript
  stands on the next line instead (23:9, `Ἐν τοῖς προφήταις.` over his 9),
  the marker goes on the title line all the same, so the title belongs to the
  verse it introduces, with a `#` comment and a flag row: Isaiah's rule (owner
  ruling 2026-12-07, #68; until then the title ran on with 23:6). Swete numbers by the Greek order
  and chapters (his own `{Cn}` 1-52, verse numbers as printed, `{n!}` where
  he skips the verses the Greek lacks, e.g. LII 27 then 31). His table: Greek
  1:1-25:13 = Hebrew 1:1-25:13; XXV 14-XXVI 1 = (XLIX 34-39); XXVI 2-28 =
  (XLVI 2-28); XXVII = (L); XXVIII = (LI); XXIX 1-7 = (XLVII 1-7); XXIX 8-23
  = (XLIX 7-22); XXX 1-5 = (XLIX 1-5); XXX 6-11 = (XLIX 28-33); XXX 12-16 =
  (XLIX 23-27); XXXI = (XLVIII); XXXII 1-24 = (XXV 15-38); XXXIII-L = (XXVI-
  XLIII); LI 1-30 = (XLIV); LI 31-35 = (XLV 1-5); LII = LII. The margin prints
  the Hebrew chapter as a parenthesized Roman numeral beside his own
  (`XLIII (XXXVI) 1`, also in the running head `(XXXVI 2) XLIII 2`) and a
  parenthesized Hebrew verse number only where the verse numbers differ
  (`8 (7) (XLIX)`, `(28) 6`); in-text numbers occur (`κόψεις, ⁽⁶⁾ἡ μάχαιρα`,
  XXIX 6 = 47:5 + 47:6). Encoding (as 3 Kingdoms XX (XXI)): every Swete verse
  in a chapter with a parenthesized Roman numeral carries a `{=c:v}`: `v` is
  the parenthesized verse number printed beside or in it, else Swete's own
  number (ours, not printed); `c` is the last parenthesized Roman numeral
  printed. A `# margin: ...` comment line above the printed line records each
  margin entry with a Roman numeral or a parenthesized number, and the first
  line of such a chapter gets a comment saying the `{=c:n}` without printed
  parentheses are ours. Words before an in-text number run on with the
  previous common verse. Swete prints `(34)` twice: beside XXV 14 and beside
  XXVI 1 (leaf 301): `{=49:34a}` and `{=49:34b}`, letters ours. In chapters
  1-25 the parenthesized numbers are Hebrew: his IX 1 = `(VIII) (23)`, IX 2-26
  = `(IX) (1)`-`(25)` (leaf 267), so his own numbers there are the English;
  `versification.tsv` converts. His `(XXXI)` numbers (in his XXXVIII) run
  one below the English: `(XXXI) (1)` stands beside Εὗρον θερμὸν (English
  31:2) and his transposed `35 (36)`, `36 (34)`, `37 (35)` are English
  31:37, 31:35, 31:36; his XXXVIII 1 (Ἐν τῷ χρόνῳ ἐκείνῳ, English 31:1) has
  an in-text `(24)` (leaf 334) after his XXXVII 24 = (XXX) 24, a misprint
  for `(25)`, encoded `{=30:25}` with a comment and flag row. So Hebrew
  30:25 = English 31:1 and Hebrew 31:1-39 = English 31:2-40 in
  `versification.tsv`. The table keeps the Greek order (so the
  English chapters stand where the Greek has them), each verse labeled with
  its Hebrew/English reference; Swete's own reference stays in
  `verses.swete_ref` of the database.
- **Lamentations** (leaves v3 384-402) is set wholly as verse lines with the
  Psalms depth markers (`{S}`, `{S1}`, `{S2}` on every line; no `{P}`). The
  prose preface before 1:1 (`ΚΑΙ ἐγένετο μετὰ τὸ αἰχμαλωτισθῆναι ...
  καὶ εἶπεν`) is text, written as `{T}` title lines after `{C1}`, so it runs
  on into verse 1 (one row, as Ps 14). The spelled Hebrew letter centered
  on its own line before a verse (`Ἄλεφ.`, `Βήθ.`, ...) is **not text**
  (owner ruling 2026-12-04, rule 21: nothing Hebrew-derived, as for the
  apparatus notes on these letters): it is a `#` comment line where it is
  printed, `# heading: Βήθ. (a Hebrew letter name, not text: owner ruling
  2026-12-04, rule 21)`, and the verse's markers go on the line below,
  where Swete's superscript stands (`{S}{2}Κλαίουσα ...`). Each heading
  has a `flag` row on that line saying so, with how the heading was read.
  In chapter 3 one heading stands over a group of verses. Chapter 5 has no
  headings. The comments keep the headings as printed, which vary (Λάμεδ /
  Λάβδ, Σάμχ / Σάμεχ, Βήθ / Βή, Ζάιν / Ζάι, Τιαδή for Tsade; a Τίμελ at
  2:3 is a misprint). Where a heading falls inside a verse (Ἄιν. at
  3:45-46, leaf 396: 46 is printed mid-line after it) the comment stands
  between that verse's lines. In-text `(2)` at 2:2 (leaf 389): the words
  before it run on with 2:1. No other book has such headings in the text:
  Psalm 118 and Proverbs 31 print none (see Psalms above). Swete
  prints no 3:22-24 and no 3:29 (Codex B lacks them; `{25!}`, `{30!}`), so
  chapter 3 has 62 rows against the English 66. Hebrew = English, so there
  are no `versification.tsv` rows; the preface has no English counterpart
  and stands in 1:1.
- **Baruch** (leaves v3 375-383, pp. 351-359) is set as prose: `{P}` at
  indented paragraph starts only (no verse lines). Each chapter is `{Cn}{1}`
  (`{P}{C3}{1}` where the chapter starts a paragraph); the book opens in
  unaccented capitals (`ΚΑΙ οὗτοι`). The witness marks printed in the text
  are kept: `§` at 1:13 and 3:12, `¶` at 2:3 and 4:8; the `§Γ` / `¶Γ` in
  the margin are not text. There are no parenthesized numbers and no gaps:
  Swete's numbers are the English ones (chapters of 22, 35, 38, 37 and 9
  verses, 1:1 to 5:9). The subscription is in the apparatus only.
- **The Epistle of Jeremiah** (leaves v3 403-408, pp. 379-384) is one
  chapter, `{C1}`, set as prose with `{P}` at indented paragraph starts.
  The unnumbered superscription (`ΑΝΤΙΓΡΑΦΟΝ ἐπιστολῆς ...`, full-size type,
  the first word in capitals) is text, written as `{T}` title lines after
  `{C1}`; Swete's first number after it is 1, beside Διὰ τὰς ἁμαρτίας, so
  it runs on into verse 1 (one row, as the Lamentations preface and Ps 14).
  The margin's `Bar. vi. (Lat.)` is not text. Swete's 1-72 are English
  Baruch 6:2-73, in `english.tsv` (`epjer 1:1 1:72 bar.6.2`); English 6:1,
  the superscription, has no anchor of its own, as a psalm title that runs
  on. The witness marks `§` (v. 7) and `¶` (v. 24) are kept. 72 rows.
- **Ezekiel** (leaves v3 409-521) is set as prose (`{P}` at indented
  paragraph starts; no verse lines, the laments included). Parenthesized
  numbers are `{=c:v}` markers with a `# margin:` / `# in-text:` comment,
  written as printed (Hebrew); words before an in-text number run on with
  the previous common verse, and a Swete verse with no parenthesized number
  just before a differing one runs on with the common verse before it (our
  `{=c:v}`, commented and flagged): his 2:1 = end of 1:28 + in-text `(1)`;
  in-text 1:3, 16:45 (his 45 begins in 16:44), 27:19, 28:26 (his 26 begins
  in 28:25), 39:4, 39:13 (his 12 = end of 39:11, his `13 (12)`), 41:2 (his 2
  begins in 41:1), 46:22 and 47:20 (his 22 and 20 begin in 46:21 and 47:19).
  *Chapter 7*: the Greek orders the verses differently; the margin prints
  `(6) 3` ... `(9) 6`, `(3) 7` ... `(5) 9`, so the table runs 7:1-2, 7:6-9,
  7:3-5, 7:10 (the only verses out of ascending order). *Chapters 20-21*:
  his 20:45-49 are `(XXI) (1)`-`(5)` and his XXI 1-32 are `(6)`-`(37)`
  (Hebrew 21:1-5 = English 20:45-49, 21:6-37 = 21:1-32, `versification.tsv`);
  at his 21:20 no parenthesis is printed (runs on with Hebrew 21:24) and
  Hebrew 21:25 starts at an unparenthesized superscript 25 in the text.
  Codex B lacks 1:14, 10:14, 11:11-12, 27:31, 32:19, 33:26 and 40:30: Swete
  skips the number (`{15!}`, `{13!}`, `{32!}`, `{20!}`, `{27!}`, `{31!}`), so
  those chapters have one or two verses fewer than the English.
- **Psalms of Solomon** (leaves v3 789-811, pp. 765-787) are set wholly as
  verse lines with the Psalms depth markers (`{S}`, `{S1}`, `{S2}`; no `{P}`).
  Each psalm is a chapter `{C1}` ... `{C18}`; the Greek-numeral heading
  (`Αʹ` ...), the Roman numeral and the margin siglum `r` are not text.
  Psalm 1 has no title and opens in unaccented capitals (`ΕΒΟΗΣΑ`). Psalms
  2-18 have an unnumbered title in small type (`{T}`), and Swete's first
  number after it is 1: the title runs on into verse 1 (one row, as Ps 14).
  Numbered verses that start half a step deeper than the left edge, and
  second stichs set slightly deeper than usual, are `{S1}`; `{S2}` is kept
  for turned-over line ends and a `διάψαλμα.` standing deep on its own line
  (17:31). Witness marks `§`/`¶` printed in the text are kept (2:31, 5:16,
  8:13, 16:8); the siglum letter beside them is not text. There are no
  parenthesized numbers and no gaps: 332 rows, 1:1-8 to 18:14. The
  subscription is in the apparatus only.
- **Wisdom of Solomon** (leaves v2 624-663, pp. 604-643) is set wholly as
  verse lines with the Psalms depth markers (`{S}`, `{S1}`, `{S2}`; no `{T}`,
  no `{P}`), like Job. Each chapter is `{Cn}{S}{1}`; the book opens in
  unaccented capitals (`ΑΓΑΠΗΣΑΤΕ`). Numbered verses set half a step in are
  `{S1}`; unnumbered lines that open a new couplet at the left edge are `{S}`.
  Witness marks `¶`/`§` printed in the text are kept (8:5, 12:10, 14:19,
  17:18, 18:24). Swete prints parenthesized numbers in stretches (2:25 in the
  text; 5:14-6:12 one ahead, with no (23) in ch. 6; 7:22 in the text; 9:19 in
  the text; 11:6-26 one ahead; 17:11-21 one behind; 19:13-21). They are the
  **Vulgate's** numbers, not the English ones: Swete's own numbers already
  match the English division (chapters of 16, 24, 19, 20, 23, 25, 30, 21, 18,
  21, 26, 27, 19, 31, 19, 29, 21, 25 and 22 verses; 436 rows, 1:1 to 19:22).
  So, as with the Hebrew numbers in Psalms, they are kept as `#` comments
  only, not `{=c:v}` (rule 7's aim is anchors that match the English
  Bibles; confirmed by the owner, 2026-12-07, #68). No
  subscription in the text; it is in the apparatus. Every page carries heavy
  handwritten ink and pencil notes, which are not text.
- **1 Esdras** (leaves v2 149-181, pp. 129-161) is prose with `{P}`; it
  opens in unaccented capitals (`{C1}{1}ΚΑΙ`). Unlike Wisdom, the numbers
  Swete prints in parentheses, in the margin and inside the text, are the
  traditional English (KJV) ones (his 1:4 holds `(5)` before κατὰ τὴν
  γραφὴν), so they are ordinary `{=c:v}` markers (rule 7; coordinator's
  call, 2026-12-10). They run ahead of his own through much of the book
  (his 1:4-55 are common 1:5-58, 2:6-25 are 2:7-31, 3:14-23 are 3:15-24,
  5:41-70 are 5:42-73, 6:8-33 are 6:9-34, 8:6-92 are 8:7-97 and 9:48-55
  are 9:49-55), with numbers in the text elsewhere (3:9, 4:15, 4:59,
  5:7-8, 5:22-30, 5:39, 6:3-4, 9:13); chapter 7 has none. A parenthesized number
  inside the text gets its `{=c:v}` there; a Swete verse that starts with no
  parenthesized number of its own runs on with the common verse in force
  (`{12}{=1:13}`, with a `#` comment and a flag row), and where his own
  number equals the common verse in force it is left bare (`{=5:23}` ...
  `{23}`, one row, as Gen 22:4). Every printed line with a parenthesized
  number has a `# margin:` / `# in-text:` comment. His 8:16 prints `(17)`
  with `(20)` under it: `{16}{=8:17,20}`. No `(27)` is printed in chapter 5
  (his 26 is `(26)`, his 27 `(28)`), so the table has no 5:27; and his 2:25
  holds an in-text `(31)`, so the table has a 2:31. 449 rows, 1:1 to 9:55.
  No subscription in the text; it is in the apparatus. Many pages carry
  handwritten underlines, brackets and marks, which are not text.
- **Judith** (leaves v2 801-834, pp. 781-814) is set as prose (`{P}` at
  indented paragraph starts; a chapter opening mid-line gets `{Cn}{1}` with
  no `{P}`), except the song 16:2-17 (leaves 832-834), which is verse lines
  with `{S}` first on every line whatever its depth; 16:1, which introduces
  it, and 16:18-25 are prose. The book opens in unaccented capitals
  (`ΕΤΟΥΣ`); the title `ΙΟΥΔΕΙΘ` is not text. Swete prints parenthesized
  numbers beside nearly every verse, in the margin and inside the text
  (`(5a)`, `(1b)`, `(7, 8)`, `(14-16)`, `(12)` before a word ...). They are
  the **Vulgate's** numbers, not the English ones: Swete's own numbers
  already match the English division (chapters of 16, 28, 10, 15, 24, 21, 32,
  36, 14, 23, 23, 20, 20, 19, 14 and 25 verses; 339 rows, 1:1 to 16:25; no
  `english.tsv` rows). So, as in Wisdom, they are kept only as `#` comments
  (`# margin: 6 (7, 8)`, written in the printed order, so `(8) 8` on the odd
  pages, whose margin is on the left; `# in-text: (6) before καὶ ἐπέθηκεν;
  the Vulgate number, a comment only`), never `{=c:v}` (coordinator's call,
  following Wisdom's ruling of 2026-12-07, #68). Swete's own numbers neither
  skip nor repeat. The witness marks printed in the text, `¶` at 11:13
  (`χερσὶν¶`, leaf 824) and `§` at 13:9 (leaf 827), are kept. No
  subscription in the text; it is in the apparatus.
- **Tobit** (leaves v2 835-868, pp. 815-848) prints two texts on every
  page: the B text (book `tob`, `main`) above a horizontal rule and the ℵ
  text (book `tob-s`, `comparison`) below it, then one apparatus for both
  (filed under `tob`: *The apparatus*, "A leaf shared by two books"). Each
  leaf has a page file in each book's directory, each with a box around its
  own block only. Both are prose with `{P}`; the book opens `{C1}{1}ΒΙΒΛΟΣ`
  in unaccented capitals with no `{P}`, and a chapter opening on an indented
  line is `{P}{Cn}{1}`. B sets the prayer of chapter 13 (from 13:1b) as verse
  lines, `{S}` on every line with no depth markers; ℵ sets it as prose. The
  parenthesized numbers Swete prints beside many B verses, in the margin or
  in the line (`8 (7,8)`, `10 (11,12)`, `(6)` before ἐπορευόμην), are the
  **Vulgate's**, as in Wisdom: `#` comment lines above the printed line
  (`# margin: 8 (7,8)`, `# in text: (6) before ...`), never `{=c:v}`; Swete's
  own numbers are the verse numbers. Plain margin dashes are not recorded.
  The editorial asterisk at 7:1 is left out. ℵ's own numbering has gaps and
  transpositions, marked as printed: 4:6 runs straight on to 4:19 (`{19!}`,
  leaf 845), 9 prints 2, 4, 3, 5 (`{4!}{3!}{5!}`, leaf 856), 11 prints one
  superscript `12, 13` (`{12}{=11:12-13}` then `{14!}`, one row, leaf 859),
  13 has no 7-9 (`{10!}`, leaf 864), 14 prints 7, 9, 8, 10 (`{9!}{8!}{10!}`,
  leaf 867). The tables: `tob` 244 verses, 1:1 to 14:15 (chapters of 22, 14,
  17, 21, 22, 18, 17, 21, 6, 12, 19, 22, 18 and 15); `tob-s` 228 rows.
  Swete's chapter 6 opens at καὶ ἐπαύσατο κλαίουσα in both texts.
- **Odes** (leaves v3 835-858, pp. 811-834; Codex A's fourteen odes, the
  whole book as Swete prints it, the New Testament odes XI-XIII included:
  owner, 2026-12-07) are set wholly as verse lines with the Psalms depth
  markers (`{S}`, `{S1}`, `{S2}`; no `{P}`). Each ode is a chapter, `{C1}`
  ... `{C14}`, by its Greek numeral (Ode VI's is printed `Ϝʹ`). The book
  title ΩΔΑΙ, the Greek-numeral heading, the Roman numeral and the source
  passage in the outer margin (`Exod. xv. 1—19`, `Luc. i. 68—79`) are not
  text: `# heading:` and `# margin:` comment lines above the title. The
  unnumbered title line (`ᾨδὴ Μωυσέως ἐν τῇ Ἐξόδῳ.`, `Προσευχὴ Ζαχαρίου.`)
  is text, `{T}`, and is verse 1 of the ode, as in Psalms. **Verse
  numbers are Swete's, which are the source passage's** (coordinator's
  call): where an ode's first number is 1 (I, II, III, IV, VIII, XIV) the
  title runs on into it (one row); where it is later the title stands
  alone as verse 1 and the verses keep their printed numbers (V `{3!}`, VII
  `{10!}`, IX `{26!}`, X `{52!}`, XI `{46!}`, XII `{29!}`, XIII `{68!}`;
  VI opens at 2, which follows the title's 1). Printed gaps and order are
  kept: VII prints no 15 (`{16!}`), XIII no 74 (`λατρεύειν αὐτῷ` runs on
  with 73, `{75!}`), and X prints 57, 59, 58, 60 and 68, 71, 72, 69, 70, 73
  (`{59!}` ...). **Ode IV is printed in two parts**, IVa (Isa 5:1-9) and
  IVb (Isa 26:9-20), both in `{C4}`; Swete numbers 9 twice, so the two
  verses take our letters, IVa's `{9}{=4:9a}` and IVb's `{9!!}{=4:9b}`,
  with a `#` comment. IVb's title line opens 4:9b: `{T}{9!!}{=4:9b}§Προσευχὴ
  Ἠσαίου.` (a `{T}` inside a chapter must carry the number of the verse it
  opens on its own line; Swete prints IVb's superscript 9 before Ἐκ, on the
  next line). **Ode XIV is numbered by line**: Swete prints a line count
  every fifth line (1, 5, ... 45) and his apparatus cites single lines
  (6, 12, 13, 21, 26, 36), so every printed line is its own verse, `{S}{n}`,
  1-46; the turned-over `ἀμήν.` under line 35 is `{S2}` and not counted.
  The Odes have no English Bible numbering, so `english.tsv` gives every
  verse none (`verses.english_ref` NULL; the site's verse ids are the
  `lxx-` ones only). Witness marks `§`/`¶` printed in the text are kept,
  on title lines too (`{T}§Προσευχὴ Ἰωνᾶ.`). There are no parenthesized
  numbers. The subscription is in the apparatus only.
- **Sirach** is two books. *The prologue* (`sir-prol`, leaf v2 664, p. 644)
  is prose whose margin numbers (1, 5, 10, 15, 20) count printed lines, and
  the apparatus cites it by line; so it is chapter 1 with **one verse per
  printed line**, 1:1-22, the numbers ours but for those five (a comment
  says so). A word hyphenated across a line break belongs to the line it
  starts on: the next line's marker follows its second half (`νασθαι
  {5}τοὺς`). The title and the heading πρόλογος are not text (the
  inscription is in the apparatus). English Bibles print the prologue
  unnumbered, so `english.tsv` gives it no English reference. *Sirach*
  (`sir`, leaves v2 665-774, pp. 645-754) is set wholly as verse lines with
  the Psalms depth markers, like Wisdom (`{S}`, `{S1}`, `{S2}`; no `{T}`,
  no `{P}`); it opens in unaccented capitals (`ΠΑΣΑ`). A verse marker goes
  where the superscript stands, even mid-line (1:9 `Κύριος {9}αὐτὸς`).
  **Numbering:** Swete's own numbers are the verse numbers and already
  follow the modern English division. The second numbering he prints in
  parentheses beside most verses, in the margin and in the text (`(16) 14`,
  `24 (27)`, `⁽¹⁰⁾καὶ`), with a parenthesized Roman numeral in chapters
  30-36 (`XXXIV (XXXI)`), is the Vulgate's: kept as `# margin:` /
  `# in-text:` comments only, as in Wisdom. Misprinted or doubled ones
  (14:18's `(12)`, 12:7's second `(5)`, 39:17's `(26)`) and a margin dash
  (`17 —` at 20:17, `— 10` at 7:10) stay in those comments as printed.
  Codex B lacks, and Swete does not number, 1:5, 1:7, 1:21, 3:19, 3:25,
  10:21, 11:15-16, 13:14, 16:15-16, 17:5, 17:16, 17:18, 17:21, 18:3,
  19:18-19, 19:21, 20:3, 22:9-10, 24:18, 24:24, 25:12 and 26:19-27 (`{n!}`
  after each gap). He prints 17:10 before 17:9 (`{10!}`, `{9!}`, `{11!}`)
  and 7:16-17 twice (`(17) 16`, `(19) 17`, then `(18) 16`, `(19) 17`):
  `{16}{=7:16a}` ... `{16!!}{=7:16b}`, letters ours. **Chapters 30-36 are
  printed in the Greek order** under Swete's own numbers: 30:1-24, 33:13b,
  34, 35, 36:1-16a, 30:25-40, 31, 32, 33:1-13a, 36:16b-31. The chapters out
  of sequence are `{C33!}`, `{C30!}` and `{C36!}` (`status` checks the
  mark), and his own half verses `13ᵇ`, `16ᵃ`, `13ᵃ`, `16ᵇ` become common
  half verses so each stands once: `{C33!}{13!}{=33:13b}`, `{16}{=36:16a}`,
  `{13!!}{=33:13a}`, `{C36!}{16!!}{=36:16b}`. The table keeps the printed
  order, as Jeremiah's does. **Headings** printed in the text (B's section
  titles: `Ἐγκράτεια ψυχῆς.` 18:30, `Λόγοι παραβολῶν.` 20:27, `Παιδεία
  στόματος.` 23:7, `Αἴνεσις σοφίας.` 24:1, `Περὶ τέκνων.` 30:1, `Περὶ
  βρωμάτων.` 30:16, `Πατέρων ὕμνος.` 44:1, `Προσευχὴ Ἰησοῦ υἱοῦ Σειράχ.`
  51:1) are text, by Isaiah's and Jeremiah's rule: the superscript stands
  on the next line, and the markers go on the heading line, with a `#`
  comment and a flag row. Two unnumbered lines before `XXXIX 1` (Πλὴν τοῦ
  ἐπιδόντος ...) run on with 38:34, as printed. Witness marks `¶`/`§` in
  the text are kept; the subscription is in the apparatus only; the heavy
  ink and pencil notes are not text. 1,372 rows, 1:1 to 51:30.
- **1 Maccabees** (leaves v3 618-685, pp. 594-661) is Codex A's text, set
  as prose like 2-4 Maccabees (`{P}` at indented lines; `{P}{Cn}{1}` for a
  chapter on an indented line, none for one opening mid-line; a capital
  after a wide space inside a line is no `{P}`). It opens in unaccented
  capitals (`ΚΑΙ ἐγένετο`); the title `ΜΑΚΚΑΒΑΙΩΝ Α` is not text. The
  letters and decrees run on as prose. One quotation is set as two
  indented verse lines, `{S}` on each (7:17, leaf 646); the lament at 9:21
  is set apart only by a wide space inside its line and is an ordinary
  line with a `# printed:` comment. Em dashes (8:4, 10:20) are written as
  spaces with a `# printed:` comment, as in 2 Maccabees. Swete's own
  numbers are the English ones (925 rows, 1:1 to 16:24); there are no
  parenthesized numbers. No subscription in the text; it is in the
  apparatus.
- **2 Maccabees** (leaves v3 686-732, pp. 662-708) is Codex A's text, set
  as prose like 3 Maccabees (`{P}` at indented lines; `{P}{Cn}{1}` for a
  chapter on an indented line, none for one opening mid-line; a capital
  after a wide space inside a line is no `{P}`). It opens in unaccented
  capitals (`ΤΟΙΣ ἀδελφοῖς`); the title `ΜΑΚΚΑΒΑΙΩΝ Β` is not text. The
  second letter (`Καὶ οἱ ἐν τῇ Ἰουδαίᾳ ...`, 1:10) starts an indented line
  with no number: it is the rest of Swete's verse 10, `{P}` and no verse
  marker. The letters quoted in the narrative (11:16-38 and others) run on
  as prose. Where Swete sets something apart, the page file keeps the
  words as an ordinary line with a `# printed:` comment above and an
  `ambiguous: format` flag: the em dashes of a parenthesis (3:11, 15:36;
  the checker allows no dash, so each is a space), the quotation centered
  on its own line at 7:6, and the watchwords in uncial type, written as
  capitals with their printed accents (`ΘΕΟΥ͂ ΒΟΗΘΕΊΑΣ` 8:23, `ΘΕΟΥ͂ ΝΊΚΗΝ`
  13:15; the lunate sigma as Σ). Swete's own numbers are the English ones
  (555 rows, 1:1 to 15:39). The parenthesized numbers at the end
  (`(37)` in the text and margin at 15:36, then `37 (38)`, `38 (39)`,
  `39 (40)`) are the Vulgate's, as in Wisdom: `#` comments only, no
  `{=c:v}`. The closing line `Ἐνταῦθα δὲ ἔσται ἡ τελευτή.` is indented and
  unnumbered, `{P}` in 15:39. No subscription in the text; it is in the
  apparatus.
- **3 Maccabees** (leaves v3 733-752, pp. 709-728) is Codex A's text (B
  lacks the Maccabees), set as prose: `{P}` at indented paragraph starts;
  a chapter opening on an indented line is `{P}{C4}{1}`, one opening
  mid-line has no `{P}` (`... ἔχουσαν {C7}{1}Βασιλεὺς`). The book opens in
  unaccented capitals (`Ο ΔΕ Φιλοπάτωρ`); the title `ΜΑΚΚΑΒΑΙΩΝ Γ` is not
  text. The two letters (3:12-29, 7:1-9) run on as ordinary prose, with no
  heading line set apart. Swete's brackets are kept (`[τὸν θεὸν]` 4:16,
  `πρή[σα]ν[τα]` 5:43). There are no parenthesized numbers, and Swete's
  own numbers are the English ones, except that he prints no 2:1 (chapter
  II opens at his 2: `{P}{C2}{2!}Κύριε`), so chapter 2 has 32 rows against
  the English 33 (227 rows in all, 1:1 to 7:23). No subscription in the
  text; it is in the apparatus.
- **4 Maccabees** (leaves v3 753-786, pp. 729-762) is Codex A's text, set
  as prose like 3 Maccabees (`{P}` at indented lines; `{P}{Cn}{1}` for a
  chapter on an indented line, none for one opening mid-line). The book
  opens in unaccented capitals (`ΦΙΛΟΣΟΦΩΤΑΤΟΝ`); the title `ΜΑΚΚΑΒΑΙΩΝ Δ`
  and the handwritten ink note above it on p. 729 are not text. Witness
  marks `¶`/`§` printed in the text are kept where they stand (V breaks
  off at 5:11 `λῆρον¶` and resumes at 12:1; Π's fragment at 8:5-6 and
  9:28-32). The epitaph at 17:9-10 (`Ἐνταῦθα γέρων ἱερεύς ...
  ὑπομείναντες.`) is set in an accented uncial display type; it is written
  in ordinary lower case with its printed accents and breathings, capitals
  only where a breathing stands before the letter (`Ἐνταῦθα`, `Ἐβραίων`).
  There are no parenthesized numbers and no gaps: Swete's own numbers are
  the verses (484 rows, 1:1 to 18:24). No subscription in the text; it is
  in the apparatus.
- **Editorial marks** in the text, such as Swete's asterisk at Gen 37:1 tied to
  a note, are apparatus and are left out.
- **Daniel** is printed twice: the Old Greek (Chigi MS 87, `ΔΑΝΙΗΛ ΚΑΤΑ ΤΟΥΣ Ο'`)
  on the even (left) leaves, book `dan` (leaves v3 522-598), and Theodotion
  (`ΚΑΤΑ ΘΕΟΔΟΤΙΩΝΑ`) on the facing odd leaves. Only the Old Greek is
  transcribed (data/AGENTS.md rule 6): Theodotion's pages are never
  transcribed, and the transcription made earlier was deleted (#221). Susanna
  and Bel follow as separate books, the same way. Swete prints no
  Aristarchian signs (※ ÷ ↙) in the Old Greek's text; his apparatus reports
  them, for 87 and the Syro-Hexapla (#221, #222). Prose with `{P}`; the Song of
  the Three (3:52-90) is verse lines, `{S}` on every line (as Jonah's
  prayer). *The Prayer of Azariah and the Song* (Greek only): Swete numbers
  them with his own running 3:24-90, without parentheses, and prints his 91-97
  with `(24)`-`(30)`. Chapter 3 keeps his numbers (owner, 2026-12-01, #67):
  `{P}{24}` ... `{90}`, `{91}` ... `{97}`, with no `{=c:v}` (the
  parenthesized `(24)`-`(30)` are recorded in a `#` comment), so the table
  runs 3:1-97 (`dan.3.91`); `english.tsv` gives 3:91-97 the English 3:24-30
  and 3:24-90 none. `books.tsv` counts 12 chapters.
  *Chapters 3-4*: Swete's own 3:98-100 are `(1)`-`(3) (IV)` and his 4:1-34
  are `(4)`-`(37)`: here his parentheses give the English numbers directly
  (Aramaic 3:31-33, 4:1-34), so no conversion. *Chapters 5-6*: his own
  numbers are the English ones and the parentheses the Aramaic: his 5:31 is
  `(VI) (1)`, his 6:1-28 are `(2)`-`(29)` (Old Greek: `1 VI (2)` with the
  `(2)` in the text, so the words before it run on with 6:1);
  `versification.tsv` converts (Aramaic 6:1 = English 5:31, 6:2-29 =
  6:1-28). Chapters 4-6 print gaps (blank space where the Old Greek lacks
  verses): his 4 prints 1-2, then
  7 (10), 9 (12), 8 (11) (transposed, `{9!}`, `{8!}`), his own lettered 14a,
  30a-c, 34a-c with no parenthesized number run on with the common verse
  before (`{14a}{=4:17}`), no 31-32 (`{33!}`); before his 5:1 an unnumbered
  summary of the chapter in small type beside the margin V is its title
  (`{C5}{T}` lines, one row with 5:1, as the Lamentations preface); his 5
  lacks 14-15, 18-22, 24-25; his 6 lacks 8 and prints `12 a (13 a)`, which
  runs on with 6:13 (a whole verse and its half cannot both be given).
  The table then has, per chapter (English count 21, 49, 30, 37, 31, 28, 28,
  27, 27, 21, 45, 13): 21, 49, 30 (+ A 67), 31, 22, 27, 28, 27, 27, 21, 45,
  13. The pilot's leaves
  526-527 held only their first two lines; they were redone (2:1-10).
- **Susanna and Bel** (Old Greek, leaves v3 600-608 and 610-616, every
  second leaf; Theodotion on the facing odd leaves is not transcribed) are
  each one chapter, `{C1}`, of prose with `{P}`, as Daniel. The Old Greek lacks
  verses here and there and Swete skips the numbers: every number that does
  not follow by one is `{n!}`, with a `#` comment line saying which numbers
  are not printed (Susanna 11, 15-18, 20-21, 24-27, 42-43, 46-47, 49-50;
  Bel 12-13, 25, 29). Where Swete prints one superscript for a range
  (Susanna `44-45`, `60-62`; Bel `15-17`, `31-32`, in the margin and the
  text), the verse carries his **last** number with the range as the
  common verse, `{45!}{=1:44-45}`, `{62!}{=1:60-62}`, `{17!}{=1:15-17}`,
  `{32!}{=1:31-32}` (one row; every verse in it counts as given), so the
  next number runs on from it and Susanna's lettered 62a-b follow his 62
  (Josh 12:21-22 had used the first number, `{21}{=12:21-22}`). Susanna's
  own lettered verses 35a, 51a, 62a and 62b are `{35a}` etc. Susanna opens
  in unaccented capitals (`ΚΑΙ ἦν`). Bel's centered superscription (`Ἐκ
  προφητείας Ἁμβακοὺμ ...`) is a `{T}` line and its own verse 1, because
  Swete's numbers there start at 2 (as Ps 3); the Epistle of Jeremiah's
  superscription runs on into its verse 1 because his numbers there start
  at 1. Both follow the print. Neither book needs `english.tsv` rows: the
  numbers are the English ones where the verse exists (English Bel 1 is
  Theodotion's opening verse; here verse 1 is the Old Greek's
  superscription).

### The owner's rulings on the transcription calls (#68)

The numbering encodings, run-ons, our own `a`/`b` letters and the doubtful
readings that the coordinators chose, book by book, were put to the owner in
#68. The owner confirmed every one as encoded (2026-12-07). That covers:

- Exodus 35-40 letters and run-ons, and Exod 37:1-3 on leaf 214.
- Lev 8:10a/10b and the 25:55 run-on.
- Joshua's run-on markers, the one row 12:21-22, the comment-only numbers of
  chapter 21, Swete's lettered verses and the verses he lacks.
- 1 Kingdoms 2:10a-b, the run-ons and 31:13.
- 3 Kingdoms XX/XXI, the half-verse letters, the rule for bare parenthesized
  numbers, the run-ons and the unnumbered sentences.
- Proverbs 17:19a/20a and 19b/20b, 15:28-29, the 16:5-8 run-ons and the
  leaf 443 period.
- The Twelve: Zech 2:10-13, the inferred chapters of parenthesized numbers,
  Joel III's `{=4:n}` and the readings flagged there.
- Isa 64:1 as `{=63:20}`.
- The Lamentations preface and its letter headings.
- Daniel's lettered verses and title, with chapter 3 as Swete's 3:1-97 (this
  supersedes the old section A proposal).
- Wisdom's parenthesized (Vulgate) numbers as comments only.

The owner changed three things:

- **Oracle headings:** one rule for Isaiah and Jeremiah, the marker on the
  heading line (above, under Isaiah and Jeremiah).
- **Letter numerals** (`ιβʹ`, `κʹ`, `σνʹ` ...) take a numeral lemma, glossed as
  the number. The literal layer's form rows already do this: `ιβʹ` is δώδεκα
  "twelve", and `σνʹ` is its own lemma, "two hundred fifty". `data/greek` keeps
  no lemma for them, because its lemmas come only from the other Greek tables.
- **Misprints kept as printed** (Lev 5:18 `ὑ ἱερεὺς`, 6:11 `αὐτοὺ`, 17:2
  `Δάλησον`, 23:13 `ἳν`; Josh 10:5 `καὶ·`, 15:8 `προσώπον`, 18:14 `το`, 19:37
  `Ἀσσαρέι`; 1 Kgdms 25:10 `αὐτσῦ`; Hos 13:14 `μοῦ`, Amos 8:11 `Κύριου·`,
  Jonah 4:2 `οἷ`, Zech 9:15 `Κύριὸς`): the Greek stays as printed. The literal
  layer glosses the intended word by a word override, a form row or the
  verse's pin, whose `why` names the misprint.

`books.tsv` gives Daniel's manuscript as 87 (Holmes–Parsons 88).

### Page format

```
# theoldtestamenti00unknuoft leaf 0036 (printed page 4)
# box 230 2680 185 1960
# done 2026-11-25 swete-pilot-1
καὶ ἔσονται οἱ δύο εἰς σάρκα μίαν. {C3}{1}{=2:25}καὶ ἦσαν οἱ δύο γυμνοί, ὅ τε
Ἀδὰμ καὶ ἡ γυνὴ αὐτοῦ, καὶ οὐκ ᾐσχύνοντο.
{P}{=3:1}Ὁ δὲ ὄφις ἦν φρονιμώτατος πάντων τῶν θηρίων τῶν ἐπὶ τῆς γῆς
```

Header lines (written by the tools): scan and leaf, the main-text box in page
pixels (`y0 y1 x0 x1`), and the done stamp (date, method). Then one printed line
per line (`#` lines below the header are comments). Markers:

| Mark | Meaning |
|---|---|
| `{C3}` | Swete's chapter 3 starts; after a lettered section, `{C3}` again where Swete reprints the numeral of the chapter it interrupted (Esth `III 14`) resumes chapter 3 at its next verse |
| `{CA}` | Swete's lettered section A starts (Esther's Greek additions A-F, the letter printed in the margin beside verse 1); its verses are `{1}`, `{2}`, ... as printed, Swete's `A:1`; `versification.tsv` gives the table its lettered verses (`1:1a`). Sections run A, B, C ... and do not advance or reset the numbered chapters |
| `{7}` | Swete's verse 7 starts (where his superscript stands); the common reference becomes chapter:7 |
| `{=2:25}` | the common reference from here until Swete's next `{n}` (his parenthesized number, in the margin or the text); may go backwards, but each common verse is given once per book |
| `{=31:48a}` | the same for a half verse (Swete's `(48 a)`, or our letters where he prints a number twice) |
| `{=40:30-31}` `{=36:34,36}` | one Swete verse for several common verses, as printed (`(30, 31)` with consecutive numbers is a range); the first may be a half verse, `(17 b-19)` = `{=9:17b-19}` (3 Kgdms 10:23) |
| `{C33!}` | Swete's chapter as printed, out of sequence (Sirach 30-36 in the Greek order: `{C33!}`, `{C30!}`, `{C36!}`); a chapter may be visited twice, each Swete verse still once per chapter except as `{n!!}` |
| `{52!}` | Swete's verse 52 as printed, out of sequence: his own numbering skips (Gen 31:52) or prints a number early or late (Num 6: 23, `{27!}`, `{24!}`, 25, 26; Num 10: 33, `{35!}`, 36, `{34!}`) or opens a chapter on a later number (1 Kgdms 18: `{C18}{6!}`); each Swete number still occurs once per chapter, except as `{n!!}`. An unmarked break in sequence fails |
| `{31!!}` | Swete's own number printed a second time in the chapter (2 Kgdms 23: 29, 31, ... 39, `{30!}`, `{31!!}`); it must have occurred before; both places of the common verse take our letters (`{=23:31a}`, `{=23:31b}`) |
| `{42a}` | Swete's own lettered verse as printed (superscript `42a`, margin `42 a` without parentheses: Josh 21:42a-d, 24:33a-b): an extra Greek verse after his 42, not a half of it; only after `{42}` or another letter of 42; table verse `42a` |
| `{P}` | the line starts an indented paragraph |
| `{S}` | the line is a line of poetry; in Psalms `{S}` at the left edge, `{S1}` indented, `{S2}` a turned-over line end |
| `{T}` | a line of a psalm's unnumbered superscription; the first `{T}` after `{Cn}` starts verse 1 |
| `¶` `§` | witness marks printed in the text |

Lines starting with `#` are comments. A line ending in `-` continues on the next
line, or on the next leaf's first line. Files are read in leaf order; a page
that starts mid-verse continues it. `npm run gsb:swete:verses -- PAGE-DIR`
previews a table from every page in a directory.

## Method (version `swete-2`)

Three readings of each page, all from the page image, collated token by token;
OCR is a list of places to look again, not a vote.

1. **Fetch** (`npm run gsb:swete:fetch -- VOL LEAF...`; `doctor`, or
   `make gsb/swete/doctor`, checks ffmpeg, Tesseract, the pinned `grc` model
   and the cache): the page image,
   archive.org's hOCR for the leaf (**reading A**) and a fresh Tesseract 5 pass
   with `tessdata_best/grc` (**reading B**), all in `~/.cache/gsb-swete`.
2. **Box**: the main-text box per leaf, excluding running head, margins and
   apparatus (suggested from the OCR, checked by eye; the suggestion errs
   loose on the left, where a clipped letter hurts the OCR more than a
   sliver of margin).
3. **Reading C**: the transcriber reads the image in strips of five lines at
   full resolution and writes the page file.
4. **Collate** (`npm run gsb:swete -- collate`): A and B are cut to the box
   (words whose left edge is in it; lines with too little Greek dropped; lines
   overlapping by more than half merged), normalized (spacing breathings before
   capitals, elision marks) and aligned with C by a weighted LCS. Differences
   of a known OCR kind are settled by class: R0 OCR lost the word, R1 verse
   superscript fused into the word, R2 ano teleia read as `" : '` or elision
   mark dropped, R3 junk appended, R4 brackets dropped, R5 Latin look-alike
   letters, R6 the other OCR agrees with C (letters differ), R7 the other OCR
   agrees with C (OCR only lacks diacritics). Everything else, and three
   mandatory checks where both OCRs fail together (H1 breathing on a capital or
   capitalized diphthong, H2 accent before an enclitic, H3 acute/grave before a
   capitalized word), is cropped from the image at 3× and settled by eye. The
   decision file is reconciled on every run: settled decisions follow their
   word through line shifts and box changes, stale TODO rows are dropped, and
   no settled decision is ever dropped. A lone OCR `;` (Swete's thin space
   before the question mark) is joined to its word.
5. **Validate** (`done`, `status`): markers, NFC, characters, brackets, Swete's
   own verse order (breaks only where marked `{n!}`, each number once per
   chapter), each common verse given
   once per book, every decision settled.

Version `swete-pilot-1` (Genesis leaves 33–37, Daniel 522–525, of which the
Theodotion leaves 523 and 525 were later deleted, #221; the pilot's
526-527 held only their first two lines and were redone with `swete-2`) did steps 1–4 by
hand with throwaway scripts; its measured accuracy, cost and hazards are in the
beads issue `ursinia-vff.6` in jamesaorson/ursinia, the project's first home.

## The apparatus

Swete's critical apparatus, the small notes at the foot of each leaf, is
transcribed beside the page files (#218, part of #217) for the whole Old
Testament (owner, 2026-12-03). Pilot: Ruth, leaves 570-576 (`make
gsb/swete/apparatus/status BOOK=ruth`); test leaves Gen 92, Exod 214, Ps 240,
Isa 150 and Dan 522. Its rows are loaded into `gsb.sqlite` as
`witness_readings` (source `swete`; outside the deuterocanon, #217), and
`make gsb` writes `data/reports/swete-b-alone.tsv`,
where B stands alone or nearly alone, and `data/reports/swete-unresolved.tsv`,
the abbreviated readings our words do not complete (#272; the rest are
`witness_readings.resolved`) (`data/README.md`, "Reports"). `make gsb/swete/apparatus/batches` lists every book's leaves by
state and the batches left for batch agents (the gsb-transcribe skill).

| File | What |
|---|---|
| `apparatus/<book>/v<vol>-<leaf>.txt` | One leaf's notes for this book, as printed (the source of truth). |
| `apparatus/<book>/v<vol>-<leaf>.decisions.tsv` | That leaf's decisions: `book scan leaf line text basis`, written by `apparatus flag`. |
| `apparatus/NN-<id>.tsv` | Generated (`make gsb/swete/apparatus/rows BOOK=ruth`): one row per witness of each note, from the done leaves. |

### Apparatus file format

```text
# theoldtestamenti00unknuoft leaf 0571 (printed page 539)
# box 2591 3047 159 2013
# collated A
# done 2026-12-03 swete-apparatus-1
1:11 {Νωεμείν} Νοομμειν A | θυγ. μου] + πορευθηται A | {ἄνδρας} ανδρες A
1:15 {Νωεμεὶν} Νοεμμειν A | συννυμφος] pr η A | επιστραφητι B*A] επιστραφηθι B¹ᵇ
```

The header is as in the page files (`box` is the apparatus band, `Y0 Y1 X0
X1`), with `collated` (tooling round 7): the margin siglum beside the
first apparatus line, as printed (`A`, `AF`, `DE`, `ℵAQΓ`; `-` for none,
Daniel's `Syr`), the manuscripts the leaf's notes collate besides the
text's own. A blank margin means no other manuscript is present: write
`-` (owner, 2026-12-04, #217; 1 Kgdms 600-601, where A is lacking, and 3
Kgdms 741). Where the margin is blank but the notes still cite a collated
manuscript, Swete left the siglum out: the check refuses `-` there, so
leave the line unwritten and report the leaf. Exod 165 and 168 and Num 361
are such leaves; their notes cite only A and F (and correctors), and they
carry `# collated AF` by the owner's decision (2026-12-04, #217), not from
the margin. Gen 117's margin prints its E in italic, the form the notes on
leaves 116-118 give E, and is written so (`D𝐸F`; the same manuscript).
**A misprinted siglum** is recorded in a header line `# misprint REF
SIGLUM` (owner, 2026-12-07, #217): on the verse line REF, the witness
SIGLUM, as written in the note, is Swete's misprint and names no
manuscript. The note stays as printed; the collated check passes over the
siglum, and its rows keep it with the status `misprint` (manuscript NULL in
`gsb.sqlite`), no witness's reading. The parser refuses one the line does
not cite. Log the reading in the leaf's decisions too. Lev 220 is the one
such leaf: its margin is `AF`, but note 1:8 prints `στ sup ras Eᵃ`, and E
has no Leviticus, so it carries `# collated AF` and `# misprint 1:8 Eᵃ`.
`apparatus ocr` writes it from Tesseract's English OCR of the
margin (a suggestion: ℵ is read S, R or N) or says it could not;
`apparatus collated BOOK LEAF SIGLA` sets it by hand. A witness whose
manuscript is not in it, B, or the text's own where B is lacking (A in
Genesis and 1-4 Maccabees, 87 in Daniel; ℵ alone in Ps 105:27-137:6, where B cited is
reported too) is reported: `apparatus done` warns, `apparatus
status` and `make check/data` fail. A leaf without the line (every leaf
before round 7) is checked for ℵ only, where Sinaiticus does not survive
(`ALEPH` in `src/gsb/swete-apparatus.ts`: Gen 23:19-24:46, Num
5:26-7:20, 1 Chr 9:27-19:17, 2 Esdras from 9:9, Lam to 2:20, and the
books it keeps whole). The OCR cleanup reads `δ`/`Δ` as ℵ only on a leaf
that collates it (the line, or that coverage), and otherwise as A (or a
bold verse 5 before a word). Then **one line per verse entry**: Swete's own `chapter:verse` (his
Roman numeral is printed only where the chapter changes, his verse number in
bold; we write both on every line), a space, and the notes **as printed**,
separated by ` | ` (a stroke inside parentheses does not separate). A note
on several verses is a range (`3:91-92`, across chapters `1:29-2:3`, as
Swete's `29—II 3`), or verses apart, `2:22,24` (Swete's `22, 24`). `inscr` and `subscr` are the title notes (`Subscr Ρουθ B
τελος της Ρουθ A` is `subscr Ρουθ B τελος της Ρουθ A`). A note wrapped over
printed lines is one line; a word hyphenated at a line end is joined
(`Νοομ-μειν` is `Νοομμειν`).

As printed: the Greek unaccented, as Swete sets it; his sigla with their
correctors and marks in Unicode modifier letters (`B*`, `Bᵃᵇ`, `B¹ᵇ`, `Aᵐᵍ`,
`ℵᶜ·ᵃ`, `ℵᶜ·ᵃ,ᶜ·ᵇ`, `Dˢⁱˡ`, `B?ᵛⁱᵈ`: a superscript `?` is written on the
line), with the superscript parentheses and spaces he prints (`Bᵃ⁽ᵛⁱᵈ⁾ᵇ`,
`F¹⁽ᵐᵍ⁾`, `Bᵃᵇ ᵐᵍ`); his brackets for letters a manuscript has lost
(`ευλ[ογησεν] D`, `[sic]`, `ανοισει[.]`); his italic capitals as the mathematical italic letters (`𝐷`, `𝐸`:
in Genesis, Grabe's readings of the lost parts of the Cotton fragments,
beside the roman `D` of the fragments themselves); his Latin
(`om`, `pr`, `+`, `sup ras`, `in mg`, `seq ras 1 lit`, `(sic)`, `(superscr)`,
`superscr`, `rescr`, `hab`, `postea ras`, `pr tit`, `c seqq coniung`,
`(item 2)`, `(bis)`, `1°`, `2°`); abbreviations with their point (`θυγ. μου`,
`συλλ.`) or bar (`κ̅ς̅`, `π̅ρ̅ς̅`, a combining overline U+0305 on each letter;
`Δᾱδ` with ᾱ); a thin upright stroke printed against a word (`εκλαυσᾱ|`,
`πληρης|`) is kept against it, and is not a separator. Codex A is Latin `A`,
never Greek `Α`. Origen's signs (`※`, `÷`, `↙`, `∸`, attributed to 87 in
Daniel, to Qᵐᵍ in the Prophets) are kept where printed, each its own token.
**The obelus with dots** (owner ruling 2026-12-07, #222): a bar with a dot
or dots (`∸`, `⨪`, as at Dan 3:40) is 87's obelus, and its material is
kept. Swete's *Introduction to the Old Testament in Greek* (1900, pp. 71-72;
archive.org `introductiontool00swet`, leaves 91-92) says why: in the
manuscripts the obelus is "a horizontal straight line (—) ... with or
without occupying dot or dots (∸ ⨪ ÷); the form ÷ was known as a
*lemniscus*, and the form ⨪ as a *hypolemniscus*", and the attempts to give
the forms distinct values "have been shewn by Field to be untenable". The
preface of his volume 3 says nothing of 87's signs.
The margin siglum beside the first apparatus line (the manuscripts the
apparatus collates, left on even pages, right on odd) is not a note and is
left out.

**Spacing in a superscript** (#218, tooling round 3). Swete sets a
modifier after a corrector sometimes with a space (`Bᵃ ᵛⁱᵈ`, `F¹ ᵐᵍ`,
`Bᵃᵇ ᵐᵍ ⁱⁿᶠ`, `B? ᵛⁱᵈ`) and sometimes close (`Bᵃᵛⁱᵈ`, `F¹ᵐᵍ`), and the
next siglum spaced or close (`Bᵃᵇ ᵐᵍ ⁱⁿᶠAF`, `Bᵃᵇ ᵐᵍ ⁱⁿᶠ AF`). The rule is
to keep what is printed, zooming (4x) to see it; never flatten a spaced
superscript or space a close one. The parser reads both as the same
witness, and a run either way keeps every witness (`BᵃᵇᵐᵍⁱⁿᶠAF¹ ᵐᵍ` is
Bᵃᵇᵐᵍⁱⁿᶠ, A, F¹ ᵐᵍ). A superscript printed after a space ends where a
siglum's capital begins: `Bᵃᵇ ᵐᵍAF`, `Bᵃᵇ ⁽ᵛⁱᵈ⁾AF` and `Bᵃ ᵐᵍ ⁱⁿᶠA` are
Bᵃᵇ ᵐᵍ (Bᵃᵇ ⁽ᵛⁱᵈ⁾, Bᵃ ᵐᵍ ⁱⁿᶠ), then A and F (before tooling round 4 the
raised letters swallowed the sigla after them, and those manuscripts had
no rows: 22 rows on 13 leaves, restored by regenerating the rows). A `*`
after a raised word is part of it too (`ℵᶜᵉʳᵗᵉ *`).

**Sigla.** Swete's lists (vol. I leaf 32, vol. II leaf 20, vol. III leaf
24) and the leaves give: ℵ A B C D (𝐷) E (𝐸) F G ... O Q R T U V Z, Γ Δ Π,
87 (Codex Chisianus of Daniel), and in the Psalms of Solomon the lower-case
c h i l m p r v. The parser takes any Latin capital or mathematical italic
capital, ℵ, Γ Δ Θ Λ Π, a number of two or three digits (`seq ras 10 litt`
is a count, not a siglum, and so are `10 vel 11 litt` and `10 circ litt`), and the lower-case letters in `pssol` only, each
with its correctors. A parenthesized group of sigla after others, `𝐷ˢⁱˡ
(Dᵛⁱᵈ)`, adds witnesses to the reading. `Syr` (the Syro-Hexapla) and
`Sync` (Syncellus, Enoch only) are not Greek manuscripts of the text: see
rule 21 below.

**A leaf shared by two books** (one book ending and the next starting on
the same leaf; none in `leaves.tsv` today, as each book there begins on a
new page) has one file in each book's directory, each with only that
book's notes and the same band; `apparatus ocr` takes the band below the
main text of both books' page files and says the leaf is shared.
**Tobit** is the exception: its two texts (`tob`, B, above a rule; `tob-s`,
ℵ, below it) share every leaf, and Swete prints one apparatus under both,
citing ℵ's hands beside A and B's. It is filed whole under `tob` (ℵ's
readings are witnesses there, whatever the margin siglum: ℵ counts as
collated on every Tobit leaf), and `tob-s` has no apparatus files; the
`apparatus` commands send `tob-s` to `tob`, and `apparatus batches` leaves it
out. A note on words of ℵ's text alone has no lemma in `tob`'s verse, so
`rows` reports it unmatched.

A note is one of:

- `lemma] readings`: the words of our text before `]` (the first `]` that
  closes no `[`), perhaps with witnesses that read them, wherever printed
  (`επιστραφητι B*A]`, `Μοολει Bᵃᵇ (Μοολι AF)]`, `Ιορδανην (Bᵃ ᵐᵍ)]`), an
  occurrence after any word (`αυτου 2°]`, `υδατος 2°...εποιησεν]`), a gap
  (`τω σω...την κραταιαν]`), an abbreviation (`θυγ. μου]`) or a remark
  (`ενκατελιπεν (εγκ. Bᵇ)]`, `λιβα BAᵃ (sup ras)]`);
- `om words sigla`: the words omitted are the lemma, with an occurrence or
  a gap as printed (`om και γε A`, `om εν λυπαις...ζωης σου E`);
- `{lemma} readings`: Swete prints the reading alone (`Νοομμειν A`); the
  lemma in braces is **ours**, the word of our verse text the reading stands
  for, written as in our text, never printed by Swete. Supply it only where
  one word or span of the verse is plainly the one meant; otherwise leave
  the note without a lemma (its rows say `no-lemma`).

Readings are words followed by their witnesses: `pr X` adds X before the
lemma, `+ X` after it, `om` omits it, plain words replace it. A
parenthesized group with sigla, `(τις BᵃᵇA)`, gives more readings. A
superscript naming two hands is two witnesses: the first hand and a
corrector (`B*ᵇ`, `B*ᵛⁱᵈᶜ`, `B*⁽ᵛⁱᵈ⁾ ᵇ?`) or two doubtful correctors
(`A¹?ᵃ?`); correctors that agree are one (`Bᵃᵇ`, `Bᵃ?ᵇ`). Raised Latin
words (`ⁱᵃᵐ`, `ᵃⁿᵗᵉ`, `ᵃⁿᵗᵉᵃ`, `ˢᵃˡᵗ`, `ᵛⁱˣ`, `ᶜᵒᵐᵐ`, `ⁿⁱˢⁱ`, ...) and a
raised parenthesis (`⁽ᵛᵉˡ ᵃ·ᵇ⁾`) are never a hand: they stay in the siglum
of the hand they qualify, one witness (`ℵⁱᵃᵐ ᵃⁿᵗᵉ ᶜ·ᵃ`, "already before
c.a"; `ℵ* ᶜᵒᵐᵐ`; `ℵᵃ ⁽ᵛᵉˡ ᵃ·ᵇ⁾`). `(? R)` with no reading is a remark on R,
doubtful, never agreement. A verse number
inside a reading (`+ (26) και ...`) is a mark, not the siglum 26.

More that the parser reads (wave 2, #218):

- a word with its place printed before `om`, with no `]` (`εως 3° om E`,
  `εκαστος 2° om A*ᵛⁱᵈ`): read as `om εως 3° E`, the lemma εως 3°;
- a parenthesized remark with its own sigla gives them rows: `(om B*A)`
  omits the lemma, or, after a `pr` or `+` reading, lacks the addition
  and so agrees (`pr σεμιδαλις Bᵃ?F (om B*ᵛⁱᵈA)`); `(hab Aᵃ)`, `(superscr
  F¹)`, `(ras ℵᶜ·ᵇ?)` agree; a reading of part of a reading stands for its
  own lemma word (`τουτο ημιν] υμιν τουτο (τουτο Aᶜ?ᵐᵍ) A`: Aᶜ?ᵐᵍ on
  τουτο); after `hab` the letters a witness has follow it (`(hab F .αι)`);
- Latin that names a place in our text, `post`, `ante`, `usque`, takes the
  Greek after it as a mark: `συ post ενποιη A` and `αυτου 1°] post
  καρδιαν A` are transpositions (but `post ενν. ras 2 litt` stays an
  erasure); `Ισραηλ 1°] hiat F multa desiderantur usque Ισραηλ 2°`;
- a word with letters Swete brackets (`[Χ]οδολλα[γομορ] D`, `[προσ]ηνεγκαν`)
  is a word; a remark in brackets (`[sic]`, `[ν superscr]`) is a mark;
- dots against a word for letters lost (`ενε...`, `.αι`, `...πορ.`) keep it
  one word; in a lemma they are a gap (`κακ... αυτους 1°` is κακ. ... αυτους;
  `...ην αυτης` a gap, then ην); six dots (`επαυσαντο......της`) are one gap;
- `bis` inside a remark (`(ρ 1° ras bis A¹?ᵃ?)`, erased twice) is not two
  places;
- a primed letter is the Three only as their siglum (below); a numeral
  inside a reading (`hab ιʹ χρυσω̄`) is a word.

More (wave 3, tooling round 4):

- a word with its place printed before `pr` or `+`, with no `]` (`ταυτα pr
  και Aᵇ`): read as `ταυτα] pr και Aᵇ`;
- `bis` in a lemma without parentheses (`Λεβνα bis]`, `ουτος bis]`) is
  `(bis)`; two points are a gap (`Βαλα ..Ερωμωθ]`), and a siglum set close
  after dots for letters lost is its own (`αυγ..Bᵃ`, `ε...F`: write them as
  printed);
- a quoted remark, straight or curly quotes, is one remark, Greek in it or
  not (`"εις saltem ει"`, `“εις saltem ει”`);
- **a parenthesized remark or spelling with no sigla, among a reading's
  sigla**: a remark with Latin in it belongs to the siglum before it only
  (`αυτας Bᵃᵇ (sup ras) AF`, `+ παραχρημα Bᵃᵇ (superscr) AF`, `μαχαιρας B*
  (η sup ras) AF`, `BᵇAᵃ (sup ras) F`: Aᵃ); a Greek spelling belongs to the
  sigla after it (`βασιλειων B?A (βασιλιω̄) F`: F reads βασιλιω̄; `ατειχιστοις
  Bᵃᵇ et (ατιχ.) AF`, `D (..τε) E`: a part of a word, or one with lost
  letters, rides on their row as a mark), or, where none follows, to the
  siglum before it (`αερος B* Fᵛⁱᵈ (.ερος)`). This does not change round
  3's rule for a parenthesized reading **with** its own sigla: sigla after
  it belong to the reading before it (`πολις ℵ* (-λεις ℵᶜ·ᵇ) Q*`). Swete's
  usage on waves 1-3 bears both out: a spelling with no siglum stands
  before the manuscript that spells so, a Latin remark after the hand it
  describes;
- inside an addition (before its sigla), a parenthesized group with sigla is
  about the addition's words before it and stays on it as a mark (`+ ...
  τη Λεβμνα (Λεμνα F) και ... AF`, `+ και τας θυσιας υμων (om F* hab F¹
  ᵐᵍ) και ... F`): its witnesses are hands of the addition's own and get no
  rows of their own;
- `hab` after a witness starts a reading of its own: in `(om περι αυτων A*
  hab Aᵃᵐᵍ)` Aᵃᵐᵍ has the words (agrees);
- a remark with no Greek inside the lemma is on the whole lemma before it
  (`τω θεω σου (in mg et sup ras Aᵃ)]`);
- a raised letter inside a word is its letter (`καᶿα` is καθα);
- Swete's `[` misprinted for `]`, a `[` after a word that nothing closes,
  ends the lemma (`εισεσπασαντο [επεσπασαντο E`; write it as printed);
- a note on two places with their own sigla, `om οτι 1° DE : 2°, 𝐷E`, is
  two notes (DE on οτι 1°, 𝐷E on οτι 2°);
- brackets of lost letters across words (`[τη ημε]ρα τη [ο]γδ. D`) are
  words, not a remark;
- a thin line-end stroke printed spaced inside a reading (`ους | κατεκληρ.`)
  is told from the separator by what it cuts: a piece before ` | ` with no
  siglum is not a note, so it is joined to the next. Write the stroke as
  printed, spaced or close.

More (wave 4, tooling round 5):

- a primed letter after `adscr` is a numeral, not one of the Three (exod
  20: `εγω] adscr α′ Bᵃ ᵐᵍ`, `μνησθ.] adscr δ′ Bᵃ ᵐᵍ γ′ A¹ ᵐᵍ`, the
  commandments' numbers in B's and A's margins), and a number after
  another's witness is written beside too (kind `remark`);
- `corr X` after a witness starts X's own reading: the corrector restored
  our text (`συλλεγοντα (συλλεγοντες B* corr Bᵃᵇ)]`: Bᵃᵇ agrees);
- `hab ... et sine W X`: X has the words but W, so omits W (`om εν χειρι
  Μωυση αυτω B* (hab Bᵃᵇ ⁽ᵛⁱᵈ⁾ et sine αυτω AF)`: AF omit αυτω); an
  omission of some of the lemma's words, in a group after the lemma or
  inside it, is on those words (`παν εφ ο 1° B¹?ᵇ (om εφ B*)]`: B* omits
  εφ);
- Swete's doubled `]` (`μετ αυτου] μετ αυτων] AF`) is read without the
  second; a stroke he misprints for `]` before a Latin remark (`Ναυη |
  inter υ et η ras 1 lit A?`) is read as `]`. Write both as printed;
- a bracket of Greek words alone is letters a manuscript has lost
  (`ο]υ μη [φαγω εως του] λα.. ℵ`: words); a bracket with Latin or a `?`
  in it is a remark (`[ν superscr]`, `[? Εδιουρ]`);
- a part of a word with its siglum close after the dots, in parentheses
  inside a reading (`του πατρος (π..F) σου AF`), is what that witness
  shows of the word before it: a mark on the reading;
- a raised `⁽ᵐᵍ⁾` that also closes an outer parenthesis Swete never closes
  (deut 18:22 `om εκεινος 2° A* (hab A¹?ᵃ?⁽ᵐᵍ⁾ F | ...`) closes it there;
- numbers after `item` or `ita` are verses, never sigla, in parentheses or
  in a remark: `(Λευιτ. BᵇAF item 14)` and `(ita 9, 17)` repeat the rows
  at those verses, as `(item N)` does;
- two points before a space (`Αλουα.. Θεκουμ]`) are a gap, and a lemma may
  have two gaps or more (`Ιαζηλ...και Ρεηρωθ (...)...και Βηρσαφης]`: each
  part the nearest after the one before);
- a supplied lemma of two words apart is written with the comma
  (`{μνησθῆτε, ποιήσητε} μνησθηται, ποιησηται F`), and a short line-end
  stroke inside a reading after a supplied lemma no longer splits the note
  (`{οὔσης ἢ ἐπὶ} ουσ... | επι F`).

More (wave 5, tooling round 6):

- a siglum printed before its reading inside a `sed` remark is that
  reading's (gen 27:45 `(sed 𝐷 ατεκνωθω)`: 𝐷 reads ατεκνωθω), and sigla
  set close after a single point are sigla (deut 22:26 `+ αυτου.AF`);
- a stroke set close between a siglum and the next note's word splits the
  notes (exod 27:21 `αυτον AF|εναντιον]`); a remark between `et` and a
  siglum is of the sigla after it (exod 28:11 `A et (om διαγλυψεις) F`);
  Latin after a reading's witnesses, before words with a witness of their
  own, is that witness's (lev 21:18 `τυφλος η χωλος BᵃF non inst η χ. Bᵇ`,
  kind `remark`; josh 15:29-32 `(αι A* superscr κ A¹)`: A¹ wrote κ above);
- a `(` Swete never closes closes before the next ` | ` (deut 22:23 `om
  εν πολει A* ᵛⁱᵈ (εν πολει κοιμηθη sup ras Aᵃ | ...`); a raised `⁾` with
  none opening is part of the siglum (`Bᵃ ᵛⁱᵈ⁾ᵇA`);
- two words apart with the place on the first (lev 24:10 `Ισραηλειτιδος
  2°, Ισραηλειτης]`); a gap ending in one word and its place where the
  nearest end is not that place (exod 29:9-10 `{αἰῶνα ... μαρτυρίου 2°}`:
  every end is counted);
- in `(hab Bᵃᵇ ᵐᵍ ⁱⁿᶠF και αφαγν. εν τη ημ. A)` (num 19:19) Bᵃᵇ ᵐᵍ ⁱⁿᶠ
  and F have the lemma and the words are A's (with a word more, an
  `addition`); one witness at two places (num 21:19 `.α—|ηλ (1°)
  .α.|λιηλ (2°) F`) gives a row at each; a bracket with a witness among a
  reading's sigla is a group (`Fᵐᵍ [Μανθαναειν F¹ ᵐᵍ]`); a doubtful
  restoration set close (`συναγαγ—|[συναγαγειν ?]`) is a remark;
- Swete's `]` misprinted for `|` after an om note is two notes (gen 29:35
  `om ετι 1° E] om τουτο 1° E`);
- what a witness shows of an addition, its letters lost, adds it too (gen
  29:20 `+ ... 𝐷ˢⁱˡ (...ν αυτου...ο αγαπ....D)`);
- notes on whole verses have the status `verse` and their own kinds: a
  verse our text lacks (`23:2 ουκ εισελευσεται ... Bᵃᵇ ᵐᵍ et sup ras Aᵃ
  (om B*F)`: an `addition`, and `om` there `agrees`), verses added (`pr vv
  21—22 F`) or put in another order (`23:24,25 transp ut vid Aᵃ`,
  `transposition`). A note with a lemma on a verse our text lacks stays
  `no-verse`.

More (wave 6, tooling round 7):

- strokes: a stroke misprinted for `]` before `om`, `pr` or `+` (judg 4:13
  `τον μετ αυτου | om τον A`, as before a Latin remark); a stroke set close
  on one side (`F |Ιαχειρανει]`, `Ζαραι F|{Σαουλεί}`), but not inside a word
  after its capital (`εν A|ραβωθ`); no stroke at all before a new `word]`
  after a reading's siglum (2 Kgdms 18:18 `στηλην 2°] στηλωσιν A οτι] pr
  ως A`); a colon set close after a siglum (`προσεθηκεν A: item 13`, `A:
  sup ras`);
- a piece with no siglum before ` | `: a note with its **own** lemma is
  never joined to the next; Swete leaves its witness unstated (judg 7:4
  `συν σοι] μετα σου (bis) | πας] παν B παντα A`), and its rows have no
  witness and the status `unattributed` (the last note of a line with no
  siglum is still refused, but see round 10); an `om`/`pr`/`+` note after it gives it its
  sigla (1 Kgdms 11:2 `ταυτη]+τη διαθηκη | om διαθηκην A`: A adds and
  omits);
- the multiplicatives `bis ter quater quinquies sexies septies`, `(bis
  ?)`; `item` lists with `N bis` or a bracketed remark (`(item 9 [pro
  Αδωνειου], 11, 13 bis)`, `(bis: item 38)` two here and one at 38, `(ter :
  item 29)`), `(item ... et infra)` (the verses before `et`), `(item infra
  ubique)` (none); at an `item` verse a lemma whose ending changes there is
  matched by its stem (`{Θεσβείτην}`, Θεσβείτης at 4 Kgdms 1:3); places
  after readings (`Αμαριαν (1°) Αμαριας (2°) A`) count as places;
- a note under Swete's plain number whose lemma is in its lettered verses
  (1 Kgdms 2:10 for 10a-10b) is matched there;
- `vel forte`, `pro`, `inter ... et`: the Greek after them names letters
  or a reading Swete offers, a mark (`Ιοδ vel forte Ιολ B?`, `Δ pro Λ B*`
  (Δ is a letter, not a siglum), `pro χ 2° ω B* (χ B¹)`: B¹ restores χ and
  agrees; `inter με et τρων ins ...`);
- kind `remark`: Latin remarks (`retractavit`, `adpinx`, `perier`,
  `abscissa`, `mutila`, `sign veluti apicem`, `“vid aliq passum esse”`,
  `seq ras 2 linearum`, `improb`, `aliq`), a manuscript that breaks off
  inside a word (`την Γα| B`, `Γαλααδει||... B`), letters erased with none
  written there (`ras των A?`, `υ ras A?`), unless taking them out of the
  reading before gives our text (`σου A* (ο ras A¹?ᵃ?)`, `(σ ras Aᵃ?)`:
  agrees), a letter written over an erasure in the witness's own word
  (`Μωδαδ A (δ 2° sup ras Aᵃ)`), `deest`/`hiat` (the witness lacks the
  text, `Ιεμενι A hiat R`, `deest in ℵ`; but `deest interpunct` agrees),
  and the Psalms' stichometry (`— Stich 15 BℵA 7 Rᵃ`: each count, a
  reading, for the manuscripts after it; `Stich` is no version);
- whole verses: `hunc ord sequitur A: 8, 9, 7, 10` and `anteponit` are a
  `transposition` (the numbers verses, never sigla), `6:2-5 om A` and `om
  B* (hab ...)` with no words an omission, all with the status `verse`;
- `sup ras` decides nothing on its own: whole words of ours in another
  order are a transposition (`οκτω ετη sup ras`);
- in a lemma: a siglum before what that witness shows (`καθαρισασθε A𝐷 (D
  ...ισασθε)]`), `sed om 𝐷`, `(𝐷 sine τας)` (𝐷 omits τας), and a spelling
  with no siglum after the lemma's sigla, which is the last one's
  (`αποστρεψεις BℵU (αποστεψις)]`: U);
- a spelling with letters lost among sigla is the witness **before** it
  (gen 34:16 `οικησομεν D (...κησομ[εν]) E`, D's; round 3 gave it to the
  sigla after, which is still the rule for a whole spelling); a
  corrector's spelling of an added word is an addition (`pr ετι E* (ετη
  E¹?ᵃ?)`), and an ending in parentheses (`(-ρευη F)`, `(-λεις ℵᶜ·ᵇ)`)
  rides on its reading, or as a reading of its own is the lemma word to
  the last place of its first letter, then the ending (πολις, `-λεις`:
  πολεις);
- `𝐷+𝐷ˢⁱˡ` and `𝐷 (+ 𝐷ˢⁱˡ)` are two witnesses; `επι των sup ras et pr
  και επιθησει Aᵃ` is two statements of Aᵃ; `υιος 2° υιοι A` is `υιος 2°]
  υιοι A`;
- a primed letter is a numeral, not one of the Three, where the lemma or
  the reading has a number word (`διακοσιους] ϗ καλ. ευωδ. σ′ Aᵃ ᵐᵍ`);
- matching: Swete's `2ᶜ` for 2°; `Ϗ` for και; a raised `ᶥ` (and `ᵏ`, the
  Latin raised letters with no Greek one) against Greek letters is that
  letter; an unbarred word two letters short at least is a nomen sacrum,
  so `ουρανιον` is not our οὐρανόν (a substitution); a reading inside a
  gapped lemma on its last word is on that word;
- the OCR cleanup: `⟨D/𝐷⟩` where Genesis's roman D or italic 𝐷 is read
  (the parser refuses it until written as the image shows); `N`/`IN`
  before a verse number are the chapters V and IV; the right margin's
  siglum read with a stroke (`A |`) is dropped; vol. I's E/F mapping
  follows the `# collated` line where it is written (Genesis 93-101 collate
  DE after 31:15); `apparatus done` writes
  the file NFC (`ι̅` precomposed) and runs the schema check `check/data`
  runs.

More (wave 7, tooling round 8):

- **witnesses**: two hands printed apart in one superscript are two
  witnesses, each its own row: spaced (`ℵ¹ ᶜ·ᵃ`, `Aᵃ? ᵇ?`, `B¹ ? ᵃ?` as
  B¹? and Bᵃ?), with `et` (`ℵᶜ·ᵃ ᵉᵗ ᶜ·ᶜ`, `B* ᵉᵗ ᵇ ᵛⁱᵈ`) or a comma, with
  or without a space (`ℵᶜ·ᵃ,ᶜ·ᵇ`, `ℵᶜ·ᵃ, ᶜ·ᵇ ᵐᵍ ⁱⁿᶠ`, `ℵᶜ·ᵃ ⁽ᵛⁱᵈ⁾,ᶜ·ᵇA`);
  set close they still agree and are one (`Bᵃᵇ`, `B¹ᵇ`, `ℵᶜ,ᵃ`);
- a reading with no witness, in a note with its own lemma that another note
  follows (3 Kgdms 11:5 `Μωαβ (...)] + εν τω ορει ... (λ sup ras Aᵃ) |
  ...`), is `unattributed`, as a whole note was in round 7; it never takes
  the next note's sigla;
- **one witness's remark**: Latin that a witness lacks, resumes or cannot be
  read there (`hiat`, `deest`, `desunt`, `periit`, `perier`, `hactenus`,
  `inc`, `non liq(uet)`, `superest`, `legi`, `perobscura`, `extersa`,
  `absciss.`, `evan`) is that witness's alone, never the sigla's before
  it (`γενομενας ℵ*A hiat C`, `ενπιπλαται A de C non liq`, `αυτου 3°
  ℵᶜ·ᵃR cett desunt in U usque XX 14`), kind `remark`; `in X` before such
  Latin names its witness (`in C superest tantum σσευσεν ...`); with no
  lemma it is on the whole verse (status `verse`, `34:1-2 omnia perier in
  U ab ...`). A Roman numeral or number after `usque`, `ad`, `cf.`, `post`
  or `ante` (`usque ad XVI 21`, `usque 19`, `post 18 dist B`), or a
  chapter after a gap (`ουκ...LXVIII 3`), is a place, never a siglum;
  `Cod Sin-Petr` and `Cod Frid-Aug` (the parts of ℵ) are names, not
  versions;
- `sed`, `postea` or `mox` after a witness, with no witness after, starts
  that witness's remark (`Σαρ. B¹ ᵃ ᵛⁱᵈ sed σ superscr post α`, `σοι ℵᶜ·ᵃ
  postea restit σου`, `ει 2° postea revoc`); `dein`, `mox` and `et` join
  two statements of the next witness (`ζ superscr dein om εθ. και (1°)
  Bᵃᵛⁱᵈ`, `pr ... ειπεν: mox in txt pr ... ℵ`, `(unc incl et pr ο νυμφιος
  ℵ¹)`), and the copy written twice taken out again (`bis scr` ... `om εθ.
  και (1°)`) agrees; `hab pr X W` and `(hab W om ... )` are W's;
  `(ita et R)` inside a reading gives R the words so far; an `item` list
  ending a group is every reading's in it (`(ουχ B* ουκ Bᵃᵇ: item 14)`);
- **a letter, not the word**: a letter left out that is no word of the
  lemma (`(om ω ℵ¹)`, `(om ο 1° C*)`), one written for another
  (`(Σ A¹)`, `ο 2° A¹`, `ε vel σ`), put in (`post τους ins υ A*`), or
  letters erased by count (`pr ras 1 lit A`, `seq ras 6 fere litt`, `ante
  ου ras 1 lit`) are kind `remark`, and so are `latet`, `coep`, `unc
  incl`, `dist`, `penitus`, Q's `(οι ο′ Qᵐᵍ)` with no reading; but a
  letter of ours over an erasure (`η 1° sup ras`) still agrees, and a
  letter for a letter with `pro` (`Δ pro Λ B*`) is still the witness's
  spelling, a substitution;
- `οι ο′` (the Seventy, in Q's margin) is a mark of the reading after it,
  not its words; it is not one of the Three and is never refused;
- **comparing**: a reading Swete prints with accents or breathings (only
  where they are the point) is compared with them (`{οὐ} οὗ Bᵇ` is a
  substitution); a bar over a word's last letter is a final ν (`Καδω̄`
  Καδων); `͵` after letters is an abbreviation (`εστ͵`), and so is `·`
  ending a lemma word (`πεντ·]`); an ending is placed at the longest start
  of it in our word (`(-σσεις ℵᶜ·ᵃ)` on φυλάσσεις), keeping its point
  (`(-στραφ. ℵᶜ·ᵃ)`); a whole gapped span had again (`(hab ϗ διερρηξαν οι γ
  ...)`) is read against the span;
- our words with a stroke inside one (`προσ|αγαγετε B* προσα|γαγετε Bᵇ`,
  the manuscript's division) agree with the mark `division`;
- the Psalms' stichometry printed after the last note with no stroke (`σε]
  σοι A — Stich 44 BA 42 ℵ 41 R`) is a note of its own, its counts never
  sigla, also `subscr Stich 735 B ...`, `14 A* (17 Aᵃ)`, `(de R non liq)`;
- a number Swete prints twice (2 Kgdms 23:31, Job 2:9: `{31!!}`, `{9!!}`
  in the page files) is read against the printing on the note's leaf; two
  begun on one leaf are `ambiguous`;
- misprints: a `]` for `)` that ends a note (`(hab sup ras et in mg Aᵃ]`),
  a `)` with none open (dropped), a gap before `om` with no `]`, a nested
  group (`(καταρξε (-ξαι ℵᶜ·ᵇ) αυτων ...)`, the inner hand's ending its
  own row);
- `apparatus done` refuses a siglum the leaf does not collate, as
  `check/data` and `status` do, and `apparatus ocr` never sets a band
  past the page's edge.

More (wave 8, tooling round 10):

- `tit om X W`, with no lemma, is what W omits of the title (Jer 21:1
  `tit om παρα Κυριου Q`), as `tit pr` is what it adds (`no-lemma`);
- an ending set close to `*` and raised Latin with no manuscript (Isa
  40:28 `πιναση ℵ*ᵗˣᵗ (-σι* ᶜᵒᵐᵐ -σει ℵᶜ·ᵇ)`) is the reading of the `*`
  siglum printed before it in the note (`-σι ℵ* ᶜᵒᵐᵐ`); with none before,
  no manuscript is supplied;
- `de X` before the letters a witness keeps (Isa 51:7 `(de Q* φ tantum
  superest)`) is X's remark, as `in X` is;
- `rurs` and `in notis` after a witness, with no witness after, are that
  witness's remark (Isa 51:22 `(-τως ℵᶜ·ᵃ: ς rurs ras)`, Dan 3:47
  `δεηχειτο 87ᵉᵈ διηχ. in notis`); `87ᵉᵈ`, like `Bᵉᵈⁱᵗ`, is a witness;
- a reading with no witness, then a group whose only content is letters
  written by one witness (`superscr`, `sup ras`, `rescr`, `ins`) and
  nothing after (Jer 8:17 `επιλαλησαι (λα superscr A¹)`), is that
  witness's reading, the group a mark;
- `om X (hab W)` with no omitting witness, at the line's end too (Jer
  16:10 `om Κυριος (hab ℵᶜ·ᵃ⁽?⁾ ⁽ᵐᵍ⁾)`): the omission is `unattributed`
  (the omitting hand is never supplied) and W agrees;
- the last note of a line with a lemma and Greek words alone, no siglum
  printed, after another note on the line (Ezek 22:26 `... |
  εβεβηλουμην] τα σαββατα μου εβεβηλουν`) is `unattributed` too; a line
  of one such note is still refused; and a bare lemma, nothing after its
  `]`, never borrows the next note's sigla (Ezek 33:24 `τας ηρημωμενας
  (τας ηρημωμεν sup ras Aᵃ)] | om εσμεν Qᵃ`);
- `Ακ.` after a Greek word and before a siglum is that witness's spelling
  (Jer 30:4 `Ενακειμ (εν Ακ. Bᵇ)`); heading a reading it is still
  Aquila's label and refused;
- a Greek capital written over an erasure or above, `Γ sup ras B?` (Jer
  41:16), `Γ rescr A`, is a letter, not the siglum Γ;
- a point set close before the stroke after a siglum (Jer 51:8 `om εν A.|
  om πασιν Q`) ends the note; `N bis,` in an `item` list is a verse
  (Ezek 46:5 `item 7, 11, 14 bis, 15, 20`), and that `bis` is its
  number's alone, never the note's own verse (Ezek 44:10 `ληψονται BᵇQᵃ:
  item 13, 22 bis`);
- the Psalms of Solomon: its text's manuscript is r; the Three never made
  it, so a primed letter there is a numeral, the psalm's number (`α′ om
  r`, `η′ clrᶜᵒʳʳ] ζ′ hpv θ′ r*`); a colon set close after lower-case
  sigla is its own token (`ειπον chlmpv: item 7`);
- Daniel's signs: `÷ (om 87) τη χρυση 87ᵛⁱᵈ` is 87 lacking the sign, not
  the words (one row, mark `(om ÷)`); a sign 87 places partway into the
  reading, `(※ 87)` or `(superscr ÷ 87)`, is a mark on 87's one row (its
  place among the words is not kept).

More (wave 9, tooling round 11):

- `codd`, all the manuscripts, is a witness (Ps Sol 18:4 `{υἱοὺς} υιον
  codd`), and passes the collated check as the text's manuscript does;
- a word with a stroke after it, then a siglum, is a reading when its
  final ν is barred (Ezek 44:15 `εφυλαξᾱ| Q`) or its words stand in an
  order of their own (41:7 `κατα το προσθεμα των πλευρω| Q`); a
  manuscript breaks off inside a word (a remark, round 7) only after the
  lemma's own first words (`την Γα| B`);
- `+` set close after lower-case sigla is its own token (Ps Sol 10:1 `τω
  Σαλομων chilpv+ψαλμος ι′ i`), as round 9 did after capitals;
- `(?Γ)` set close is read as the spaced `(? Γ)`: a doubtful remark row of
  Γ (Ezek 39:7 `om εν 2° A (?Γ)`), no longer a mark on the reading before;
- where a lemma's match is ambiguous with case ignored, its case decides
  if that leaves the places: Swete's capital says which word he means in
  `λέγει κύριος Κύριος` (`Κυριος]`, `κυριος]`). A capital in the lemma
  matches only a capital; a lower-case lemma word anything but a
  capitalized nomen sacrum (Κύριος, Θεός), since our text capitalizes a
  sentence or a speech (Judg 18:6 `εἶπεν Πορεύεσθε` stays ambiguous); a
  word that begins a sentence matches either;
- `deest tit in m` and `(deest tit in m)`, a witness lacking the whole
  title (Ps Sol 2:1, 4:1, ... 18:1), is a `title` row with no lemma, never
  pinned to the note's word;
- `rurs extinx` before a witness is that hand's remark (Jer 30:4
  `superscr σου ℵᶜ·ᵃ rurs extinx ℵᶜ·ᵇ`: ℵᶜ·ᵃ writes σου above, ℵᶜ·ᵇ
  strikes it out again), and Origen's sign after a reading's witnesses,
  before words with a witness of their own, starts their reading (`※
  διερευσε ... Qᵐᵍ`: the ※ is Qᵐᵍ's).

More (the Odes, tooling round 12, #66):

- in the Odes, as in the Psalms of Solomon, a primed letter is a numeral,
  never the Three (`numerals` in `src/gsb/swete-apparatus.ts`);
- a group of numerals and sigla at a note's head, before the lemma or
  after our `{lemma}`, is those witnesses' own number for the ode, a
  `remark` row of each on the lemma, not part of it: `7:1 (η′ T)
  Εζεκιου] + του βασιλεως T` (T numbers it 8), `10:1 ([η′] R ια′ T) ...`,
  `11:1 (ζ′ [R] T) ...`, `8:1 {Μαννασσή} (θ′ T) Μανασση T`;
- a chapter and verse after `a`/`ab` is a place, not sigla (10:57 `a IX 1
  repetito T`), and a verse after `(ut vid),` in an item list is a verse
  (10:77 `item 80, 81, 84 (ut vid), 85`);
- `ante 54 pos T`, a verse put before another, is a `transposition` row on
  the verse (10:55), and `suum ordinem servant in T` after an omission is
  T's own row, agreeing (10:58 `om R: 58, 59 suum ordinem servant in T`).

More (the Maccabees, #66):

- the Three never made the Maccabees either, so there too a primed letter
  is a numeral (`inscr Μακκαβαιων α′ ℵAV`, the year `α′ και ρ′ και ν′ ℵ`
  at 1 Macc 7:1; `numerals` in `src/gsb/swete-apparatus.ts`, as for the
  Odes);
- a last note after others whose lemma we supply, with no siglum printed,
  is `unattributed` like one with a printed lemma (4 Macc 13:22 `|
  {παιδίας} παιδειας`);
- a parenthesized number after `seqq` is a verse, never a siglum (1 Macc
  10:57 `cum seqq (58) coniung ℵ`);
- a modern editor's conjecture printed as a reading of its own, with no
  manuscript (`πεπωκασιν coniec Hort`, `ευγενισας coniecer Grimm
  Fritzsch`, 2 Macc 7:36, 10:13), is no Greek manuscript's reading: it is
  dropped and logged `dropped:`; one printed inside a manuscript's note
  (`(Θαρσεα coniec Hort)`) stays as printed (coordinator's call).

**A note printed across two leaves** (josh 19:2-6, 19:18-21, 19:35-38;
none in waves 1-3) is written whole on the leaf where it begins, on its
verse line there, and left out of the next leaf's file. The next leaf logs
what it prints of the note, verbatim as written on the first leaf, with
LINE 0 and a `continued:` basis: `apparatus flag josh 491 0 'λαμ per ras
Bᵇ)...Βαθαρωθ] ... Βαι|θαλβαθ A' 'continued: the head of this leaf ends the
19:2-6 note begun on leaf 490'` (the whole text, no `...` for what is
there: `apparatus flag` refuses text the first leaf's file does not have).
The OCR measure counts that text with the leaf that prints it.

**Rule 21.** Only Greek manuscripts. A note's citation of a version (Latin,
Syriac, Coptic, Armenian, Ethiopic and the like) or of Aquila, Symmachus or
Theodotion (α′ σ′ θ′, οἱ γ′ λ′ π′, and in F's margin the labels `Ακ.`,
`Συ.`, `Θε.`) is left out of the file and recorded with
`apparatus flag BOOK LEAF LINE TEXT 'dropped: ...'` (LINE 0 when none of
the verse's notes is left). A Greek manuscript's reading in the same note
stays (`προς 87 Syr` is `προς 87`). `make check/data` fails on a capitalized
Latin abbreviation (`Syr`, `Syrᵛⁱᵈ`, `Aq`) or a siglum of the Three in a
note (α′ σ′ θ′ alone, before a reading, `σ′ ο ταραξας`, or after one, `ενι
α′`; γ′ λ′ π′ after οἱ; a numeral inside a reading, `hab ιʹ χρυσω̄`, `+ α′
ετη`, is a word, and so is any after `adscr` (`adscr α′ Bᵃ ᵐᵍ`), but a
numeral α′ σ′ θ′ that ends another reading is taken for the Three: flag it
`'ambiguous: format: ...'`; the labels `Ακ.`, `Συ.`,
`Θε.`), and `apparatus ocr` lists the ones its OCR finds. Ruth has none.

**The owner's rulings on a Greek manuscript's own words (2026-12-03).**
Dropped, logged `dropped: ... (rule 21; owner ruling 2026-12-03, QN)`:
(Q1) a manuscript's own subscription, heading or colophon that names the
Hebrews, the Hexapla or Origen's copies: Qᵃ's `παρ Εβραιοις` subscriptions
in the Minor Prophets (only that witness's part; the rest of the
subscription stays), the Hebrew letter names that head the stanzas of Psalm
118 and Lamentations (with Q's scholia on their meanings), the colophons
`προς τα εξαπλα Ωριγενους` (2 Esdras, Esther), Q's margin remarks on
the Hexapla's columns (`εξασελιδον`, `πεντασελιδον`), R's `ανεπιγραφος παρ
Εβραιοις`, and A's Job 42:17e addition "from the Syriac book"; (Q2) a
margin remark about the Hebrew text (B's `ου κ′ π′ εβρ′`, Q's `ου κειτ͵ παρ
Εβρ.`, `το εβραικον`, `ο εβραιος`, `παρα τω εβραιω`; an obelus beside it
stays); (Q3) a remark reporting what the Three read (`εις τους γ′
εγεγραπτο`); (Q5) a reading credited to the Three only by a version (Dan
9:26). Kept, logged `image: kept, owner ruling 2026-12-03 (QN): ...`:
(Q4) readings credited to Origen (`Ωρ.`), Q's `πιπι`, "other copies"
scholia (`εν τισιν`, `εν αλλοις`, `τινα των αντιγραφων`) and commentator
scholia that name neither the Hebrew nor the Three; (Q6) unattributed
Q-margin readings, titles and name glosses; (Q7) "or perhaps" hands
(`ℵ¹ ᶠᵒʳᵗ ᶜ·ᵃ`), one row per hand. A note in a language other than
Greek is dropped too (owner ruling 2026-12-04: ℵ's `notulam arabicam`
at Zech 14:8, leaf 116, logged `dropped: ... (rule 21; owner ruling
2026-12-04: ...)`).

`make check/data` parses every apparatus file and checks it against
`data/schema/swete-apparatus.schema.json`.

### Rows

`apparatus rows BOOK` writes `apparatus/NN-<id>.tsv`, one row per witness of
each reading (and per witness printed with a lemma): `book ref leaf line
note lemma common words matched witness kind op reading marks status`.
`ref` is Swete's own numbering, as printed; `common` and `words` are where
the lemma's words stand in the common numbering of the verse tables and
`data/greek/` (`<common>#<n>`; `n`, `n-m`, or `n-c:v#m` for a span across
two common verses), found by building the book's verses from its page
files twice, by Swete's own numbers and by the common ones
(`versification.tsv` applied), and lining up the words (rule 7). Where they
agree, `common` is `ref` (Ruth; Psalms and 2 Esdras keep Swete's numbers in
the tables, rule 7, and `english.tsv` maps them on from there). His Gen
31:48 is common 31:51 and his 31:55 common 32:1; his Exod 35-40 follow the
`{=c:v}` markers of the page files. `matched` gives
those words; `kind` is `substitution`, `omission`, `addition`,
`transposition` (the same words in another order), `punctuation` (the same
words with a point, `·` or `;`, our text does not print there:
`εντραπησεται·επτα`, `αυτου· εκει AF`, or a point after a whole word,
`αρχων. ει και AF`, not an abbreviation; where our text has the same point
it is `agrees`, and a point after a whole word is not counted where ours
has a comma or point), or `agrees` (the witness
reads our text: lemma witnesses, `θυγατηρ BA`, a nomen sacrum barred or not
(`κ̅ς̅`, `κς` for κύριος, `π̅ρ̅ς̅` for πατρός), `ϗ` for καί, the letters
written over an erasure, rewritten or written above the line where each is
among our words' letters (`και Βοος ανε sup ras`, `εκλαυσᾱ| sup ras`, `ε 1°
et ς sup ras Aᵃ`, `rescr τηριου και εγραψεν Ιησους`, `(ε superscr F¹)`) or
are the end of the first word (`οδωκεν κ̅ς̅ την sup ras A¹` for εὐόδωκεν
Κύριος τὴν), a witness that has the text (`hab`; with words more than the
lemma it is an `addition`, `(hab και τας φυλ. της σκ. σου AF¹ ᵐᵍ ⁱⁿᶠ)`,
unless they are our own words beside it, `hab ... αποθν. εκ της παρεμβ.`), a
corrector that restored it (`corr Bᵃᵇ`), and letters with their start lost
that end our word (`(hab F .αι)` for και)), or `remark`, a note that says
something else of the witness: a marginal scholion (`adnot σχολ. ...
Bᵃ?ᵐᵍ`), a gap in it (`hiat F`, `nonnulla desiderantur`), a note written
beside (`adscr ...`), words written twice (`γης bis scr F`), a mark that
something is lacking (`aliq deesse ind 𝐷ᵃ?`), brackets (`uncis incl`),
fading (`paene evan`) or scraps (`cod ℵ supersunt fragmm tantum
levissima`), letters a corrector did not retrace (`non inst`), or an
erasure after a word (`post χρυσιου ras 1 lit A`; since tooling round 6,
before which it was `agrees`). Over an erasure the letters written there
decide, their points with them (`πεδιου· και sup ras Bᵃᵇ` agrees, not
`punctuation`), with an abbreviation set close (`εβδ.τουτου sup ras`), two
letters ending our first word before a nomen sacrum (`ου π̅ρ̅ς̅ sup ras`)
and our next words beside them (`λυγμα| τουτο in mg et sup ras` for
βδέλυγμα τοῦτο); a reading of our own words where the lemma abbreviates
them agrees. A nomen sacrum is a word's stem with a case ending of three
letters at most: `α̅ν̅ο̅υ̅` (ἀνθρώπου) for our ἀνθρωπίνου, or Ισραηλιτιδος
for Ἰσραηλείτιδος, is a `substitution`.
Another abbreviation is a variant, not agreement (`Δᾱδ` for Δαυειδ is a
substitution). A parenthesized reading inside the lemma (`πιειν (πειν B*)
και φαγειν]`) stands for the lemma words before it, as many as it has
(`at` in the parse is the last). Sigla printed after a parenthesized
reading belong to the reading before it (`πολις ℵ* (-λεις ℵᶜ·ᵇ) Q*`). A
whole note in brackets is refused: Swete's `[51 om A𝐷E]` is written `31:51
om A𝐷E` and flagged.
`(item N)` repeats the note's rows at verse N (`(item 42, 45)` at two;
`(ita 9, 17)`, and `item 14` inside a remark, the same);
`(bis)`, after the lemma or in it, gives a row for each of the two places,
`(ter)` for three, `(bis: item 11 bis)` two here and two at verse 11; a
witness followed by its place (`πηχεων B?A (bis) F (2°)`) gets that place
only. A verse may have more than one entry line (Swete prints `20—21 ...`
and then `20`): each is read as printed.

Lemmas are matched without accents, breathings or punctuation; `θυγ.`
matches by prefix, a barred `κ̅ς̅` as a nomen sacrum, a numeral `ιβ′` as
the page files' `ιβʹ`. An occurrence at the end of a lemma counts the
lemma (`την χ. αυτου 2°`), or its last word where the lemma stands fewer
times (`γην Βασαν 2°`); after a gap whose end is two or more words, of
that phrase, every end being a place (`εξ Αιγυπτου...αρκεσει αυτοις 2°`
across 11:20-22: the second αρκεσει αυτοις), after a gap ending in one
word, of that word (`και καταλυσατε ... υμων 2°`); several at the end are
as many places (`ουτε 1°,
2°, 3°`); inside it, the word before it, or where that finds none, the
words before it (`και εζησεν Καιναν 1°...`); `(2°)` after a manuscript's
spelling is the place too (`πληθῡ|θεντων (2°) B*]`). Two words joined by a
comma that do not stand together are apart (`Ισαακ, Ιακωβ`: a gap).
Where a lemma is still not found (#217): two lemma words our text writes as
one are one (`ουκ ετι` for οὐκέτι); spaced points are a gap (`εισελθω . .
συνω`, `συντιμησεως 1°.. συντ. 2°`); an occurrence inside the lemma may end
at any later place (`επακουσον 1°...μου 2°`: the first ἐπάκουσον to the
second μου); a spelling printed inside the lemma that is our text stands
for its word (`κατασκεψατε B* (κατασκαψ. Bᵃᵇ)]` for our κατασκάψατε, an
ending too, `παιδια B*ℵ (-δεια BᵃᵇA)]`), and then that reading `agrees`
and a witness of the lemma's own spelling is a `substitution` of it; where
a `bis` or `(2°)` printed with a reading asks for more places than our text
has, and the lemma names no occurrence, the places it has (`ομοιοι εμοι]
... (οιμοι bis Qᵃ)`); at a verse named by `item`, the lemma without its
occurrence, which counts in the note's own verse (`{χερουβείν 2°} ...
item 3, 5`). A lemma that matches
no span (`unmatched`), or more than one with no `1°`/`2°` (`ambiguous`), is
reported by `apparatus rows` and never guessed. Ruth: 155 notes, 178 rows,
every lemma matched.

### Method (version `swete-apparatus-1`)

1. `npm run gsb:swete -- apparatus ocr BOOK LEAF` (after the leaf's page
   file has its box): suggests the band below the main text (the lines
   below every book's main text on the leaf and above the page number and
   signature line (`SEPT.`, `N 2`, `5ΕΡΊ. 253 Ζ`; specks beside them stay
   out too), less the margin siglum, as wide as the notes' lines after the
   first; a short last line of notes at the notes' left edge stays in,
   whatever its OCR, `ηΕ` or `2107 του}`),
   writes `apparatus-box.png`, reading strips `apparatus-strip-NN.png` and
   the Tesseract `grc` OCR of the band at 2x (`apparatus.ocr.txt`) in the
   leaf's work directory, and prints the OCR **cleaned** (`normalizeOcr` in
   `src/gsb/swete-apparatus.ts`): accents and breathings stripped, Greek
   look-alike capitals in a siglum made Latin (`Α` → `A`, `ΒΑ` → `BA`),
   `οἵη`/`οπι` → `om`, `ΡΥ`/`ΡΓ` → `pr`, `Ἔ` → `+`, `[`/`||` → `|`, `29]` →
   `2°]`, `(ἴετα 2)` → `(item 2)`, `50 γὰ5` → `sup ras`, `ΒΑΡ` → `Bᵃᵇ`, `ἃ` →
   `A`, `Κς` → `κ̅ς̅`, `(510)` → `(sic)`, verse numbers out of order (`832`,
   `80`) and in vol. I `δ`/`θ` → 5/6, in vols. II-III `δ` → `ℵ`, and in
   vol. I where ℵ is collated (Gen 23:19-24:46, Num 5:26-7:20) `δ` with no
   word after it, `Ν`, `Δ`, `Ξ`, `δα` → `ℵ`, `δας.8)` → `ℵᶜ·ᵃ)`; `(Π4}0`,
   `(Πα`, `(η40` → `(hab`; `πιρ`, `πιβ` → `ᵐᵍ`; `Ξρευβου`, `Βαρειβου` →
   `superscr`; `Χ'` → `※`; `[510]` → `[sic]`; `Ισλ` → `Ι̅σ̅λ̅`; `ογη`,
   `ομη` → `om`; (wave 3) `οἵ`, `οὶ`, `οὔ`, `ΟἹ` → `om`, `Ἐκαι` → `+ και`,
   `ΒΡ` → `Bᵇ` (with `Α` before `Ρ`, `Bᵃᵇ`), `Αι` → `A*`, `ΒΙΑ` → `B*A`,
   `Αϑ` → `Aᵃ`, `Ο]5`/`ΟΙ5`/`Ο15` → `bis`, `κε` → `κ̅ε̅`, `25` → `2°` before
   a siglum, a second `]` in a note (`AF]`) → `AF |`, and in Genesis `1)`,
   `O` → `D`; (wave 4) `δαϑογ`, `δαβοσ.` → `adscr`, `adscr.`, and the
   number after it (`5“` → `ϛ′`, `ι'` → `ι′`), `ΒΑΡπιρ`, `Βαυπιρ`, `Βαπιρ` →
   `Bᵃᵇ ᵐᵍ`, `Bᵃ ᵐᵍ`, `(π|ρ)` → `⁽ᵐᵍ⁾`, `οχχ`, `ουη`, `ουλ` → `om`, `(51ς.)`,
   `(515)` → `(sic)`, `]-Ε` → `] +` and `-Ε`/`Ε` glued to a short word
   (`-Εο`, `Εσοι`) → `+`, `Τησους`, `Τωσηφ` → `Ι...`, a `Δ` ending a line
   → `A` (not where ℵ is collated), a lemma's `]` read as `)` where no
   parenthesis is open, in vol. I `δ1`, `δ2` → 51, 52, and a verse number
   with 8 for 3 that stands past the next (`18` between 12 and 14 → 13); in vol. I
   where the leaf collates F and not E (Exodus to Joshua 12:12) `Ε'`, `Ει`,
   `ΕΠ`, `K` → `F` and `AE`, `AK`, `ΔΕ` → `AF` (`ΒΑΡΑΤ`, `ΒΕΡΑΕ` →
   `BᵃᵇAF`), where it collates E and not
   F (Genesis before 31:15) `Ε'`, `Ει` → `E`, and in Genesis `7)`, `ἢ` →
   `𝐷`; hyphenated words joined, and the margin siglum dropped (said so;
   a chapter numeral, `IX 1`, is kept). Check the preview; set the band with `...
   apparatus ocr BOOK LEAF Y0 Y1 X0 X1` if it misses a line.
2. Read every strip and write the notes, starting from the OCR, checking each
   word, siglum and mark against the image; zoom (`zoom BOOK LEAF X0 Y0 X1 Y1
   4`) wherever unsure.
3. Record each uncertain or unusual reading, and every dropped citation,
   with `apparatus flag` (BASIS `image:`, `ambiguous:`, `supplied:` for a
   lemma we supply and why that span, `dropped:` for rule 21, or
   `continued:` for the head of a note begun on the leaf before).
4. `apparatus check BOOK LEAF` (read-only: the leaf's rows, stamped or
   not, and why any note fails; writes nothing), `apparatus done BOOK
   LEAF`, then `apparatus rows BOOK`: settle every
   `unmatched` or `ambiguous` lemma against the image (a misread lemma, a
   missing `2°`) or leave it reported.

`apparatus status BOOK` gives each leaf's state and how much of the OCR was
corrected (the edit distance between the OCR and the file, spaces, digits
and our refs and supplied lemmas left out; the text of the leaf's
`dropped:` rows counts with the file, since the OCR read it too, and so
does a note across two leaves, its `continued:` text with the next leaf
and not with the first), from the
raw OCR and from the cleaned OCR the `ocr` command prints. `apparatus done`
warns when the OCR shows a version or the Three and nothing is logged
dropped. Ruth: 598 of 2283 characters (26.2%)
raw, 141 (6.2%) cleaned (the cleanup was fitted on Ruth, then on wave 1's
68 leaves of Genesis to Joshua: 31.9% raw, 20.9% cleaned before, 14.5%
after; then on wave 2's 64 leaves: 15.4% cleaned before, 14.3% after, on
the 60 that were done before; then on wave 3's 68 leaves: 28.9% raw,
11.9% cleaned before, 11.2% after, on the 67 done before; then on wave
4's 64 leaves done before: 31.3% raw, 14.4% cleaned before, 12.4% after,
the notes across two leaves counted with the leaf that prints them (Joshua
17.9% to 11.1%); then on wave 5's 69 leaves: 30.8% raw, 12.2% cleaned
before, 10.6% after (11.8% from 12.5% on the leaves of waves 1-4), from
Genesis's italic 𝐷 and 𝐷ˢⁱˡ (`7)5}`, `751]`, `2Ε`), E or F read as a
word before a stroke or verse number (`Και`, `"α`, `Ια`, `Τα`, `EΞ`), om
(`ΟΠ]`, `οηΙ`, and `οι`, `ου`, `ουχ` opening a note with no `]`), pr (`ρ`,
`ργ` after a `]`), `+` glued to the word after a `]` (`Εεν`, `ΕΕκαι`),
`sup ras` (`800 ras`, `ΞAP ras`), `superscr` spaced (`Ξ ρουβου`), B's
correctors (`ΒαΡ`, `ΒΑ0`, `BP`, `ΒΕΟΑΕ`), final ς as 9, 5 or Ξ before `]`,
`297` and `τ9` for 2°] and 1°, `ς:` for ϗ, and a verse number between two
that are two apart (16 for 15; vol. I's 5 read as ο); and since round 6 E
is mapped on Genesis leaves that begin before 31:15. The test leaves
measure it out of sample: see #218). The band suggested is the band kept
(within 30 pixels on every edge) on 309 of waves 1-5's 339 leaves (306
before round 6, which keeps a signature read `ΘΕΡΊΤ.`, exod 193, and a
page number and signature read `28] 3.2`, deut 419, out, and no longer
stops at a figure in the margin beside the notes, gen 88); wave 5: 69 of
69. Before, on waves 1-4: 240 of
waves 1-4's 270 leaves (238 before round 5, which keeps a page number read
with a mark, `2, ὃ` lev 260 and `“277` deut 409, and specks in the gutter,
deut 414, out); wave 4: 64 of 65, the last (deut 409) a band set by hand
50 pixels below the last line. Of waves 1-3's other 29, 25 are wave 1's
bands set by hand wide enough to take in the margin siglum, and on the
last four (gen 36 and 92, lev 227, josh 465) the band set by hand is off,
not the suggestion.

## License

To the extent possible under law, the authors of this transcription have
waived all copyright and related or neighboring rights to it under CC0 1.0
Universal (<https://creativecommons.org/publicdomain/zero/1.0/>). No
attribution is required. Swete's printed text is itself in the public domain.
