# Philo of Alexandria, Greek and English

The archive contains all 31 works and 62 TEI editions in First1KGreek's Philo text group at revision `ed91552c52530c8f5a3ddf2dd767e899372a804c`. It includes 32 CTS catalog records and the repository's complete license. Each upstream file is stored byte-for-byte at its upstream path. The source lock records each file's pinned Git blob ID. The ZIP SHA-256 is `885592056cb011a2100cee184481bbe502828eccdd7ea175b1f4a07747507ab7`. [Pinned source tree](https://github.com/OpenGreekAndLatin/First1KGreek/tree/ed91552c52530c8f5a3ddf2dd767e899372a804c/data/tlg0018) · [Source lock](source-lock.json)

**Attribution and changes.** Philo Judaeus, *Philonis Alexandri Opera Quae Supersunt*, edited across volumes by Leopold Cohn, Paul Wendland and Siegfried Reiter. English translation by Charles Duke Yonge, *The Works of Philo Judaeus, the Contemporary of Josephus*. The Open Greek and Latin First1KGreek project supplies the digital editions. Each TEI header identifies that edition's editors, digital contributors, funders and source volume, along with its revision history. The header of the first volume names Leopold Cohn where its CTS catalog description says Leonard. The reader uses the TEI bibliographic record and digital credits for each edition. See the unmodified notices and the individual source links in the reader.

**License check.** All 62 TEI files specify CC BY-SA 4.0 in their own publication statement. The converter reads each license URL, verifies its source blob and stops on a discrepancy. The Didaske transcription and derived reading data for these works retain CC BY-SA 4.0. Didaske uses local PL/EN display titles, collapses print whitespace, groups the numbered sections in blocks of 25 within each source book, separates inline notes and indexes normalized prose. The source XML retains print milestones, layout, full editorial markup and the contributors' earlier changes. Original accents, words, punctuation, section numbers and note text remain in source order. The three notes embedded in other notes retain their nested text and labels in the converted records. [Pinned license](https://github.com/OpenGreekAndLatin/First1KGreek/blob/ed91552c52530c8f5a3ddf2dd767e899372a804c/license.md) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

| Distribution | Evidence and conditions |
| --- | --- |
| Source repository and standalone data packages | Retain upstream notices, revision, per-edition attribution, source and license links, prior modifications and Didaske's conversion notice. Share the derived edition under the same license. |
| Public static HTML | Carry the edition attribution, modification notice, linked source and license on reading pages. Publication also requires the site's release and budget checks. |
| Native app, desktop package and mobile stores | Carry the same credits and notices with the data, including offline. Review each channel's terms and effective technical restrictions before release. Stable identity, signing, devices and channel approvals remain separate gates. |

**Coverage.** This edition pair exists for every work in the pinned group. Greek and English use corresponding source references in 30 works. The English *Special Laws* (tlg024) omits 58 references present in Greek. They are I.177–193 and II.124–139, 142–144, 153–154, 161, 163–174, 177–180, 209, 212–213. Shared reference labels alone do not prove clause-level translation equivalence. The English source records Yonge's editorial numbering history. Polish display titles identify works in the interface. A Polish translation requires a separately sourced licensed text.

The pinned source contains neither Armenian nor *Questions and Answers on Genesis* or *Exodus*. The Armenian transmission and surviving Greek quotations need separate source and license reviews, including *Genesis* II.62. The Marcus English version translated from Armenian and Petit's edition of the Greek fragments are bibliographic leads. No text from either has been imported. [Library catalog](https://iucat.iu.edu/iuc/3446217) · [Royse on the Armenian transmission and Greek fragments](https://www.new.ox.ac.uk/sites/default/files/2020-10/13NCN4%20%282020%29%20Royse%20on%20Philo%20of%20Alexandria.pdf)

## Reproduce the import

From the repository root, `python3 data/build/literature.py` builds the SQLite edition database and its SHA-256 manifest offline. Run `python3 -m unittest discover -s tests -p test_literature_import.py` to compare each complete TEI body, every numbered reference and every note to the converted data. The tests also exercise the cross-edition fixtures and repeated local work IDs. To reproduce the source ZIP itself using the network, run `python3 data/build/fetch-philo.py`. The downloader verifies the original Git blob ID of every entry and replaces the local archive only after all checks pass.

## Edition inventory

CTS work identifiers below have the prefix `urn:cts:greekLit:tlg0018.`. Greek editions append `.1st1K-grc1` and English editions append `.1st1K-eng1`. Counts refer to explicitly numbered sections in the corresponding TEI. Headings and unnumbered editorial matter are retained separately in reading order. Both source SHA-1 blob IDs for each work are in the source lock.

| Work | CTS title | Greek sections | English sections |
| --- | --- | ---: | ---: |
| tlg001 | De Opificio Mundi | 172 | 172 |
| tlg002 | Legum Allegoriarum Libri I-III | 469 | 469 |
| tlg003 | De Cherubim | 130 | 130 |
| tlg004 | De Sacrificiis Abelis Et Caini | 139 | 139 |
| tlg005 | Quod Deterius Potiori Insidiari Soleat | 178 | 178 |
| tlg006 | De Posteritate Caini | 185 | 185 |
| tlg007 | De Gigantibus | 67 | 67 |
| tlg008 | Quod Deus Sit Immutabilis | 183 | 183 |
| tlg009 | De Agricultura | 181 | 181 |
| tlg010 | De Plantatione | 177 | 177 |
| tlg011 | De Ebrietate | 224 | 224 |
| tlg012 | De Sobrietate | 69 | 69 |
| tlg013 | De Confusione Linguarum | 198 | 198 |
| tlg014 | De Migratione Abrahami | 225 | 225 |
| tlg015 | Quis Rerum Divinarum Heres Sit | 316 | 316 |
| tlg016 | De Congressu Eruditionis Gratia | 180 | 180 |
| tlg017 | De Fuga Et Inventione | 213 | 213 |
| tlg018 | De Mutatione Nominum | 270 | 270 |
| tlg019 | De Somniis (lib. i-ii) | 558 | 558 |
| tlg020 | De Abrahamo | 276 | 276 |
| tlg021 | De Josepho | 270 | 270 |
| tlg022 | De Vita Mosis (Lib. I-II) | 626 | 626 |
| tlg023 | De Decalogo | 178 | 178 |
| tlg024 | De Specialibus Legibus (lib. i‑iv) | 1054 | 996 |
| tlg025 | De Virtutibus | 227 | 227 |
| tlg026 | De Praemiis Et Poenis Et De Exsecrationibus | 172 | 172 |
| tlg027 | Quod Omnis Probus Liber Sit | 160 | 160 |
| tlg028 | De Vita Contemplativa | 90 | 90 |
| tlg029 | De Aeternitate Mundi | 150 | 150 |
| tlg030 | In Flaccum | 191 | 191 |
| tlg031 | Legatio Ad Gaium | 373 | 373 |
