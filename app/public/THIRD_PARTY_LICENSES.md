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
| UBG — Uwspółcześniona Biblia Gdańska | © 2017 Fundacja Wrota Nadziei; electronic edition © 2017–2024 Logos Media. All rights reserved. Source: input-raw/UBG_2025.epub, OEBPS/Text/copyrights.xhtml (ebook v1.5, ISBN 978-83-63837-92-1). This acknowledgement is not proof of permission to redistribute; confirm with the rights holders for each channel. |
| KJV — King James Version | 1769 text, input-raw/verses-1769.json. Confirm the exact digital source, edition and territorial rights; do not make a blanket worldwide public-domain claim. |
| TR — Textus Receptus, GNT/Strong annotations | input-raw/gnt.flat.json and associated exports. Ancient scripture, the modern digital transcription, morphology, glosses and definitions have distinct provenance. Redistribution evidence for the bundled GNT data is unresolved; do not assert unrestricted reuse. |
| F35-GRC — Family 35 Greek NT, third edition | © 2020 Wilbur N. Pickering; Dwayne Green and Robert A. Boyd. [eBible source and notice](https://ebible.org/details.php?id=grcf35), [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/). Noncommercial sharing of unadapted material with credit; review conversion and store terms. |
| F35-ENG — Family 35 NT with Commentary, second edition | © 2016 Wilbur N. Pickering. [eBible source and notice](https://ebible.org/find/details.php?id=engf35), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Preserve attribution, identify adaptations and retain share-alike terms for adapted content. |

Family 35 preserves the printed reference numbering; the reader separates notes, collapses formatting whitespace and uses independent lexical lookups for inferred annotations. See [source inventory](https://github.com/tometchy/Didaske/blob/master/input-raw/f35/README.md).

## Dictionaries and Greek annotations

- Primary Greek-Polish: Maciej Rapacz, with underlying Oblubienica and BibleHub material and NA27/NA28 provenance, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Preserve attribution, noncommercial/share-alike requirements and conversion notices.
- Supplementary data retains per-entry terms: MACULA [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); Berean glosses (upstream public-domain declaration); Wiktionary [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); Morpheus [CC BY-SA 3.0 US](https://creativecommons.org/licenses/by-sa/3.0/us/); LSJ/Logeion [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Bundled GNT data remains unresolved; no blanket grant.
- Strong's Greek Dictionary (1890), XML prepared by Ulrik Sandborg-Petersen (CC0), supports the word-family derivations; Didaske's grouping and TR definitions/examples do not relicense upstream GNT material.
- See the detailed [Greek-Polish and supplement source notices](https://github.com/tometchy/Didaske/blob/master/input/GreekPolish/README.md) for individual credits, source revisions, transformations and checksums.

## Literature and editorial content

- Ignatius of Antioch: Kirsopp Lake (1912), Perseus Digital Library and First1KGreek. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Preserve source attribution and conversion notices for both editions; Didaske separates sections and notes and adapts the digital transcription. [Greek notice](https://github.com/tometchy/Didaske/blob/master/input-raw/ignatius-seven-letters.LICENSE.md) and [edition inventory](https://github.com/tometchy/Didaske/blob/master/input-raw/ignatius/README.md).
- Philo Judaeus: original Greek editions edited by Leopold Cohn, Paul Wendland and Siegfried Reiter; English translation by Charles Duke Yonge; digital editions Open Greek and Latin First1KGreek. All 62 imported TEI editions have [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) notices. Didaske uses local display titles, collapses print whitespace, groups numbered sections, separates notes and indexes text. Preserve original TEI notices and share-alike terms for the adapted reading data. [Pinned source and detailed attribution](https://github.com/tometchy/Didaske/blob/master/input-raw/philo/README.md).
- Public notes, topics, tags, indexes, commentary and embedded quotations: verify authorship and source-specific rights, including quoted material; do not infer a third-party license from availability in the repository. Private user notes remain separate.

## Forks and redistribution

A fork may use the GPL-covered code under GPLv3. It does not receive additional permissions granted privately to the original maintainer; obtain permissions directly from the rights holders where needed. A commercial fork may use the code while supplying its own suitably licensed data. This inventory does not impose a noncommercial restriction on the code itself.

For each source, before import or any new distribution, record the exact upstream edition, rights holder, public grant or separately verified authorization, permitted operations and territory, modification/attribution requirements, version or hash and channel decision. Check both the raw source and every derivative/export for applicable terms. Public repository and forks, GitHub Pages/HTML, SQLite or downloadable data, bundled/installable applications (Flatpak/Flathub, Linux, Windows, Android/Google Play, iOS/App Store) and any commercial distribution must be assessed separately. GitHub public repositories allow forking; see [GitHub Terms of Service, section D](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#d-user-generated-content). A personal-only or otherwise incompatible grant must not be used for publicly forkable data: obtain suitable permission or keep that data outside the public repository and public build inputs. If rights are unresolved, hold the affected new distribution and escalate to the owner; do not silently drop sources, rewrite public history or treat a green technical test as legal approval.

Keep this inventory and the original source notices with distributed content. See the [channel-specific release matrix](https://github.com/tometchy/Didaske/blob/master/docs/migration/repository-audit.md) for outstanding verification and source-level release gates. This notice records provenance and known terms; it is not legal advice, a complete clearance of existing publications, or a substitute for the original grants.
