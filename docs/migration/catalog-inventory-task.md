# First task for corpus growth

Produce a reproducible inventory of what changes when Didaske gains one Bible translation and one literary edition. The inventory will let the next contributor choose and test a small catalog and packaging prototype. It can be completed in this checkout using the existing corpus, without a GitHub App, publisher account, new source text or access to the production service.

Read the [historical ADRs](../adr/README.md), [owner requirements and existing reconnaissance](literature-expansion.md), [source audit](repository-audit.md), [Pages measurement procedure](pages-measurement.md) and [roadmap](migration-roadmap.md). This task supplies evidence for the growth decision and M03/M10/M14/M15. The prototype, schema changes, Philo acquisition and publication each have later acceptance work.

## 1. Trace two additions through the current checkout

Record `git rev-parse HEAD`. Trace where each addition would first disappear, collide with existing content, require a code edit or increase output size. Use one row per finding with the file and symbol, example input, observed behavior, compatibility requirement and a test that would catch the failure. Begin with the following observations from `ed245fe` and recheck them at the revision under test.

| Follow the data | First places to inspect | Question to settle |
| --- | --- | --- |
| Bible source → catalog → static pages | `data/build/snapshot.py`, `app/src/queries.json` (`translations`), `app/scripts/static.js` (`inventory`) | The generator iterates query results, but the query selects four source IDs explicitly. Would a fifth valid edition appear in both reader and HTML, with the intended order and book coverage? |
| Literary edition → passage → search hit | `data/build/schema.sql` (`fathers_works`, `fathers_passages`, `search_documents`), `data/build/snapshot.py` (`load_search`), `app/src/queries.json`, `app/src/views/reader.js` | Track two editions that use the same local work or passage number. How could a result retain its author, edition, language and source reference from import through offline navigation? |
| Reading and sharing | `app/src/routes.js`, `app/src/views/reader.js`, `app/scripts/static.js`, `tests/reader/reader.test.mjs`, `tests/visual/literature.spec.cjs` | Trace `/en/Ojcowie/Ignatius/Ef/0/`, its PL counterpart and the unprefixed alias. Include the Bible links among behaviors to preserve; the standalone PDF comparison was retired by owner decision when authors share one Literature area. |
| Existing references | `data/build/snapshot.py`, `app/src/tag-editor.js`, `app/src-tauri/src/github/tags.rs`, `tests/data/tag_reference.py` | Follow the fixture `Ignatius/Ef0,1` in `tests/test_shared_tag_snapshot.py` from Markdown through import, display, editor validation and native validation. Identify the stable keys a new author could otherwise shadow. |
| Offline loading and verification | `app/src/browser-db-worker.js`, `app/src-tauri/prepare.mjs`, `app/src-tauri/src/lib.rs`, `app/src-tauri/smoke.mjs`, `tests/data/contract.py` | Identify the download, checksum, native bundle and FTS boundaries. Separate the native smoke assertion of exactly four translations from frozen reference counts that must continue to detect lost source data. |

## 2. Measure the baseline

Use the [checkout prerequisites](../../README.md#verify-a-checkout). Run these commands from the repository root in order. The full archive is local and can take several minutes to generate.

```sh
python3 data/build/snapshot.py
python3 tests/data/check-content-integrity.py
time npm --prefix app run build:pages:tar
python3 app/scripts/check-pages.py --tar
cat build/full-site-report.json
```

In the report record the snapshot digest, raw and compressed database bytes, served bytes and file count, bytes by route family, archive bytes, full command wall time, and the archive check result. Calculate headroom as `sizeBudgetBytes - siteBytes`. The December 1 checkpoint reported 788,584,446 served bytes, leaving 11,415,554 bytes against 800,000,000. Explain changes relative to the measured revision. The tar includes padding. Hosted upload and deployment time need separate evidence.

For each proposed addition, use an explicit assumption about books/chapters/verses or works/sections/editions. From the route inventory derive which families gain pages in PL and EN, which gain aliases, and which existing pages grow in bytes even when their count stays constant. For example, the generator groups comparison routes by distinct reference across sources. A translation covering only existing references can lengthen comparison HTML without adding comparison URLs. Label projections with units and assumptions so a reviewer can recalculate them.

## 3. Deliver and hand off

Write the findings in `docs/migration/corpus-growth-inventory.md` and link the report from the current PR ADR. A reviewer should be able to reproduce the measurements, locate every assumption in code and follow one Bible addition and one literature addition end to end. Preserve the previous measurements and frozen integrity fixtures. Where a command fails, record its exit and error, the missing evidence and the next retry command.

Conclude with one bounded prototype and the measurement that would justify its adoption. Specify fixture inputs, existing URLs and references to exercise, and expected offline/search behavior. Include the owner requirement to demonstrate an additional Bible translation and a synthetic third author by data alone in the eventual acceptance suite. If the projection exceeds the budget, record the shortfall for the prototype to address. Changes to hosting, delivery policy or release channels follow the gates in the [expansion requirements](literature-expansion.md) and [roadmap](migration-roadmap.md).

Run the checkout's required final screenshot comparison and record the actual command and outcome in the current [PR ADR](../adr/README.md). Completion of this inventory means the next prototype has a measured starting point and a specified test.
