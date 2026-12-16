# Greek word formation

## Lexical bases and components

The local source is [James Strong, Dictionary of Greek Words (1890), XML edition 1.9 by Ulrik Sandborg-Petersen](https://github.com/morphgnt/strongs-dictionary-xml/tree/dd6758b82f46b620804a8ea677d715844679eea1). The XML edition is [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The original UTF-8 bytes have SHA-256 `91474213b208a4e487d35f85c10e5c90737acc69082dad15dec5431406003545`. To reproduce the local copy, run `gzip -n -9 -c strongsgreek.xml > strongsgreek.xml.gz` in a checkout of that revision. Builds verify the decompressed bytes and work entirely offline.

[The importer](../../data/build/word_families.py) accepts a small set of complete affirmative derivation phrases. One reference gives a base and two ordered references give components. It omits comparisons, uncertain origins, indirect references and definitions. The negative prefix has a separate identity from the letter alpha and connective uses of G1. Some historic proposals are disputed. The exclusion list also keeps suspect cross-references out of the index, including G1232 pointing to G1123, G1311 to G1225 and G2251 to G2349. Recheck excluded pairs against the original before adding them.

Lexeme identity, display spelling, English definitions and the first example in canonical book order come from the existing TR dataset. Its separate [distribution review](../../docs/migration/repository-audit.md) remains in force. Both sides of a lexical relationship must occur in that dataset. Dictionary entries list possible TR identities by exact form key. Other texts retain their own attribution and analysis.

## Greek roots

[roots.tsv](roots.tsv) is an editorial selection of Greek word families for Didaske. Each row gives a stable route identifier, a Greek root or its common variants, short Polish and English cues, and the explicit Strong numbers grouped under that root. The first member serves as an example of the family. Membership concerns the dictionary word. An inflected form can have a different stem. The cues describe a family and do not determine the translation of a verse.

The labels follow traditional Greek grammar, including vowel alternations. See [Babbitt on λεγ-/λογ- and γραφ-](https://upload.wikimedia.org/wikipedia/commons/3/35/A_grammar_of_Attic_and_Ionic_Greek_%28IA_grammarofatticio00babb%29.pdf#page=165), [Smyth on roots and stems](https://campus.wts.edu/~vpoythress/nt123/pdfs/Smyth.AGreekGrammarForSchoolsAndColleges1916.pdf#page=195), [Liddell and Scott on λαμβάνω](https://www.greek-language.gr/digitalResources/ancient_greek/tools/liddel-scott/search.html?lq=λαμβάνω) and [the Greek school lexicon table for πείθω and πίστις](https://www.ebooks.edu.gr/ebooks/d/8547/828/21-0072-02_Archaia-Elliniki-Glossa_B-Gymnasiou_Vivlio-Mathiti.pdf#page=48). These are teaching aids for the Greek lexicon. No prehistoric forms are reconstructed.

The initial lists were reviewed from candidates in the derivation data, with additions across spelling changes and exclusions for unrelated forms. Extending a family requires checking each identity. Never match substrings or infer roots transitively from Strong’s. A compound can belong to multiple families, and similar spelling can represent different families. Keep the stable identifiers when refining a label. Coverage is partial.

Each family has one page per interface language under `/Dictionary/family/`. Its members link to existing comparison fragments. No per-pair or per-occurrence pages are added. The same SQLite queries render the installed reader, browser fallback and public documents.
