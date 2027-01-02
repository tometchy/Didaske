# Third-party content and licensing in Didaske

## Scope of the code license

Didaske's own application source code is licensed under GNU GPL version 3 only (GPL-3.0-only; see the root LICENSE and accompanying GPL text in distributed applications). This permits commercial as well as noncommercial distribution of the code. GPLv3 section 5 (aggregation) does not extend its grant to independent third-party works merely because they are stored beside the code, read by it, or included in the same distribution.

Bible translations, source editions and annotations, lexicons, commentary, other third-party literary and editorial content, upstream assets and dependencies retain their respective copyrights and license terms. This applies to original files (including input-raw/ and input/), converted records, exported text, SQLite databases, generated HTML, search data and any offline or store bundles containing them. This is a notice of scope, not an additional restriction on GPL-covered code or a new license grant for third-party content. Software dependencies retain their own upstream licenses and applicable notices; this content inventory does not replace a dependency-license audit.

## Bible editions

### TNP — Toruński Przekład Nowego Przymierza

Copyright © Fundacja Świadome Chrześcijaństwo, 2017–2022. Seventh corrected electronic edition, 1 June 2022, ISBN 978-83-963342-2-0. The source is input-raw/Biblia_przeklad_Torunski.epub (publisher notice in intro.html); see also [publisher's edition, copyright page](https://swch.pl/tnp/tnp.pdf#page=4).

The publisher's general permission applies to electronic reproduction and distribution of the whole publication or portions of it, provided that no financial benefit is derived and the text remains unchanged. Commercial reproduction requires the Foundation's written consent. Didaske relies on this public permission, not on an individual grant. Preserve wording, editorial notes and attribution. Format conversion and search indexing must not alter the published reading text. Review each channel, including store/platform terms, against the actual permission.

**PL:** TNP © Fundacja Świadome Chrześcijaństwo. Ogólna zgoda wydawcy obejmuje kopiowanie i rozpowszechnianie elektroniczne bez korzyści finansowych i bez zmian tekstu. Powielanie komercyjne wymaga pisemnej zgody Fundacji.

### Other Bible editions

| Edition | Rights and evidence |
| --- | --- |
| UBG — Uwspółcześniona Biblia Gdańska | © 2017 Fundacja Wrota Nadziei; electronic edition © 2017–2024 Logos Media (EPUB notice: All rights reserved). Source: input-raw/UBG_2025.epub, OEBPS/Text/copyrights.xhtml (ebook v1.5, ISBN 978-83-63837-92-1). [Foundation's published copyright notice (2024 PDF, page 2)](https://www.wrotanadziei.org/images/pliki/UBG20240604.pdf#page=2) permits copying and sharing whole or part without profit or changes; commercial copying requires written Foundation consent. This public grant covers the translation text; retain the distinct electronic-edition notice and verify separately any redistribution of the EPUB's editorial/design material. |
| KJV — King James Version | 1769 text, input-raw/verses-1769.json. Byte-identical to [farskipper/kjv, pinned JSON](https://github.com/farskipper/kjv/blob/8f06584d580a767425d7d4b4c314b967e6d45ab5/json/verses-1769.json), Git blob `65283236a5b9d8fd85283ea2ff1522fa0a06ca7b`; the digital source is [dedicated to the public domain (Unlicense)](https://github.com/farskipper/kjv/blob/8f06584d580a767425d7d4b4c314b967e6d45ab5/LICENSE). Distinguish the digital source grant from historic rights in the Authorized Version in the United Kingdom; check territory before distribution. |
| TR — Textus Receptus, GNT/Strong annotations | Scrivener 1894; Honza Pokorny, [Textus Receptus data project](https://honza.pokorny.ca/textus-receptus/). All six bundled GNT exports match the [pinned upstream data files](https://github.com/honza/textus-receptus/tree/2bac2dae4a0961c84d6d544a40cbef8b8d8c4e32/data) byte for byte. The author expressly permits use of data files without limitations; the project software is GPLv3 or later, a separate grant. Credit Honza Pokorny and retain provenance for morphology, glosses and definitions. |
| F35-GRC — Family 35 Greek NT, third edition | © 2020 Wilbur N. Pickering; Dwayne Green and Robert A. Boyd. [eBible source and notice](https://ebible.org/details.php?id=grcf35), [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/). Noncommercial sharing of unadapted material with credit; review conversion and store terms. |
| F35-ENG — Family 35 NT with Commentary, second edition | © 2016 Wilbur N. Pickering. [eBible source and notice](https://ebible.org/find/details.php?id=engf35), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Preserve attribution, identify adaptations and retain share-alike terms for adapted content. |
| LXX — Swete Greek Septuagint (1907–1912; reprints through 1930) | Historical edition public domain; [OpenLXX source transcription, CC0 1.0](https://openlxx.org/data/), pinned original [Swete TSV files](https://github.com/openlxx/openlxx.org/tree/f24676c4e5b61405d80d43e0ddad883b3d5c4014/data/sources/swete), not OpenLXX’s edited Greek text. See [source inventory](https://github.com/tometchy/Didaske/blob/master/input-raw/lxx/README.md). |

Family 35 preserves the printed reference numbering; the reader separates notes, collapses formatting whitespace and uses independent lexical lookups for inferred annotations. See [source inventory](https://github.com/tometchy/Didaske/blob/master/input-raw/f35/README.md).

**UBG (PL):** © Fundacja Wrota Nadziei. Ogólna zgoda obejmuje kopiowanie i rozpowszechnianie bez zysku i bez zmian tekstu; kopiowanie komercyjne wymaga pisemnej zgody Fundacji. Zachowujemy osobną informację o wydaniu elektronicznym Logos Media.

### Verified digital provenance (2026-12-23)

The six GNT files in input-raw/ match the pinned upstream Git blob hashes:

| File | Git blob SHA-1 |
| --- | --- |
| gnt.flat.json | `156a97f178205f9b450f2d11583de59559ab62a6` |
| gnt.flat.xml | `ee5cfcbb98075282fdf87a10eb7077efd8575efe` |
| gnt.flat.yaml | `727485d70cd75aca96a9610387fb0f23dedacf0f` |
| gnt.nested.json | `ae40dc1d372315439fc0d19603d67c7deccdf841` |
| gnt.nested.xml | `f2c1adeacb3e1b793fc49b7ef194817180f40654` |
| gnt.nested.yaml | `b47362eb1ec0d3e72ac2f533973dc52f378cd174` |

The repository owner confirmed on 2026-12-23 that permissions for the previously included content had been checked and that existing use was authorized. This is the owner's confirmation, not evidence that private grants pass to forks, that every future distribution is covered, or that different digital editions have identical terms. Historical frozen snapshot metadata may still describe a pending rights review; the current source evidence is recorded here without changing the historical parity reference.

### Legacy raw file outside the reading corpus

`input-raw/JWBiblia.epub` (Git blob `ce4ae93265d7987f2563094e32d889e19789be43`) is present in the repository but is not part of the current reader/import inventory. Owner confirmation covers existing arrangements; the exact edition and public redistribution grant for this legacy EPUB have not been independently established. Do not treat it as GPL, add it to published reading data, or infer a fork permission without separate evidence. Retain the existing file pending owner review; no content is deleted by this PR.

## Dictionaries and Greek annotations

- Primary Greek-Polish: Maciej Rapacz, with underlying Oblubienica and BibleHub material and NA27/NA28 provenance, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Preserve attribution, noncommercial/share-alike requirements and conversion notices.
- Supplementary data retains per-entry terms: MACULA [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); Berean glosses (upstream public-domain declaration); Wiktionary [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); Morpheus [CC BY-SA 3.0 US](https://creativecommons.org/licenses/by-sa/3.0/us/); LSJ/Logeion [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Bundled GNT exports have the separate unrestricted data permission documented above; that does not relicense other dictionary entries.
- Strong's Greek Dictionary (1890), XML prepared by Ulrik Sandborg-Petersen (CC0), supports the word-family derivations; Didaske's grouping and TR definitions/examples do not relicense upstream GNT material.
- See the detailed [Greek-Polish and supplement source notices](https://github.com/tometchy/Didaske/blob/master/input/GreekPolish/README.md) for individual credits, source revisions, transformations and checksums.

## Literature and editorial content

- Ignatius of Antioch: Kirsopp Lake (1912), Perseus Digital Library and First1KGreek. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Preserve source attribution and conversion notices for both editions; Didaske separates sections and notes and adapts the digital transcription. [Greek notice](https://github.com/tometchy/Didaske/blob/master/input-raw/ignatius-seven-letters.LICENSE.md) and [edition inventory](https://github.com/tometchy/Didaske/blob/master/input-raw/ignatius/README.md).
- Ignatius of Antioch, Polish: Arkadiusz Lisiecki (1880–1930), *Pisma Ojców Apostolskich*, Poznań, 1924, pp. 206–247. Polona scan via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:PL_Pisma_Ojc%C3%B3w_Apostolskich.djvu); the translation and digitization are public domain ([Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/)), independently identified as public domain by [Radom Digital Library](https://bc.radom.pl/dlibra/publication/26304/edition/25363?language=pl). Didaske OCR transcription of the seven letter bodies, normalized print layout and section numbering, omitting editorial footnotes. Keep provenance; no NC/ND/SA or personal permission restrictions apply to this edition. [Edition inventory, hashes, channel decisions and editorial limitations](https://github.com/tometchy/Didaske/blob/master/input-raw/ignatius/README.md).
- Philo Judaeus: original Greek editions edited by Leopold Cohn, Paul Wendland and Siegfried Reiter; English translation by Charles Duke Yonge; digital editions Open Greek and Latin First1KGreek. All 62 imported TEI editions have [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) notices. Didaske uses local display titles, collapses print whitespace, groups numbered sections, separates notes and indexes text. Preserve original TEI notices and share-alike terms for the adapted reading data. [Pinned source and detailed attribution](https://github.com/tometchy/Didaske/blob/master/input-raw/philo/README.md).
- Public notes, topics, tags, indexes, commentary and embedded quotations: verify authorship and source-specific rights, including quoted material; do not infer a third-party license from availability in the repository. Private user notes remain separate.

## Forks and redistribution

A fork may use the GPL-covered code under GPLv3. It does not receive additional permissions granted privately to the original maintainer; obtain permissions directly from the rights holders where needed. A commercial fork may use the code while supplying its own suitably licensed data. This inventory does not impose a noncommercial restriction on the code itself.

For each source, before import or any new distribution, record the exact upstream edition, rights holder, public grant or separately verified authorization, permitted operations and territory, modification/attribution requirements, version or hash and channel decision. Check both the raw source and every derivative/export for applicable terms. Public repository and forks, GitHub Pages/HTML, SQLite or downloadable data, bundled/installable applications (Flatpak/Flathub, Linux, Windows, Android/Google Play, iOS/App Store) and any commercial distribution must be assessed separately. GitHub public repositories allow forking; see [GitHub Terms of Service, section D](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#d-user-generated-content). A personal-only or otherwise incompatible grant must not be used for publicly forkable data: obtain suitable permission or keep that data outside the public repository and public build inputs. If rights are unresolved, hold the affected new distribution and escalate to the owner; do not silently drop sources, rewrite public history or treat a green technical test as legal approval.

Keep this inventory and the original source notices with distributed content. See the [channel-specific release matrix](https://github.com/tometchy/Didaske/blob/master/docs/migration/repository-audit.md) for outstanding verification and source-level release gates. This notice records provenance and known terms; it is not legal advice, a complete clearance of existing publications, or a substitute for the original grants.
