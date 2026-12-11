# Corpus growth inventory

The full local site at `17bbeece018ddcdc777f6c4a3a736c40841dbddc` has **11,415,554 bytes of headroom**. Under the current two-language chapter and comparison layout, one additional KJV-length Bible would add at least **16,601,820 bytes of visible text alone**. Even moving the current 40.7 MB database download elsewhere would leave too little room for the ten-translation scenario below. The proposed public and offline delivery architecture builds on this measurement. [Pages and library design](pages-library-design.md)

## Reproduce the baseline

The December 1, 2026 run used the migration laptop, Linux x86-64, Node 24.22.1 and Python's SQLite 3.45.1. From the repository root, with the locked frontend dependencies installed, run the following commands. The full build writes local artifacts to `build/`.

```sh
git rev-parse HEAD
python3 data/build/snapshot.py
python3 tests/data/check-content-integrity.py
time npm --prefix app run build:pages:tar
python3 app/scripts/check-pages.py --tar
cat build/full-site-report.json
```

| Measured quantity | Result |
| --- | ---: |
| Snapshot bytes / gzip bytes served | 150,618,112 / 40,676,118 |
| Served files / served bytes | 488,134 / 788,584,446 |
| Budget / headroom in bytes | 800,000,000 / 11,415,554 |
| Uncompressed tar bytes including headers and padding | 1,162,438,144 |
| Local wall time including Vite / generator time | 161.730 s / 156.377 s |
| Independent corpus check | Passed in 14.88 s |
| Independent archive check | Passed for all 488,134 members and 453,418 sitemap URLs, 226,709 per locale |

The snapshot SHA-256 was `293a8dcfa9da3b61790cc9052c12b55752436fc342c20a2173cd0cded7a6848c`. The integrity checker compared 84,357 verses, 160,249 TNP runs, 30,096 notes, seven literary works, 205 literary passages and 105,826 search documents. It also checked the current tag Markdown. The reference ZIP digest was `15342c2665566f363d82a6f3e850925b8bb8fe4fdc33d4da83cf107e30e50e92`. The served totals match the December 1 checkpoint for the same application code. Local build time varies with machine load. The roadmap's eight-minute staging gate includes hosted deployment. [Baseline history](pages-measurement.md)

The verifier reproduced the framed SHA-256 over every member's path, size and payload, `98a3f3f4ec7c89f3c8d590b8f504f8af02c6d35bd0f8ee2162e61a3b7daacf57`. Grouping regular members by pathname gives the following totals. Each localized reading page belongs to its own route family. Unprefixed redirects, assets, sitemaps and database files each have a separate row.

| Archive members | Files | Served bytes |
| --- | ---: | ---: |
| TR word occurrences | 281,256 | 354,847,744 |
| Verse comparisons | 62,204 | 144,893,336 |
| Bible chapters | 6,454 | 94,877,016 |
| Dictionary entries | 42,528 | 68,786,520 |
| TNP notes | 60,192 | 55,498,070 |
| SQLite gzip and manifest | 2 | 40,676,372 |
| Unprefixed aliases | 34,650 | 12,584,979 |
| Remaining localized routes including catalogs | 592 | 6,740,694 |
| Sitemaps | 47 | 4,262,975 |
| Assets and top-level files | 13 | 3,493,104 |
| Ignatius chapter pages | 196 | 1,923,636 |
| **Total** | **488,134** | **788,584,446** |

For comparison, summing member sizes for the 2,378 paths matching `{pl,en}/Biblia/KJV/{book}/{chapter}/index.html` gives 24,193,264 bytes of chapter HTML for KJV alone. The table counts a chapter once per UI language even when the underlying text language is the same.

## Evidence from the import, queries and reader

| Addition or existing contract | Observed behavior at the measured revision | Compatibility test for implementation |
| --- | --- | --- |
| New Bible edition with John 3:16 | `data/build/snapshot.py` registers metadata in `SOURCES` and `load_sources` imports verses for a second fixed tuple of four IDs. In an in-memory copy of `data/build/schema.sql`, inserting two Bible sources, `KJV` and `Trial`, with the same verse gave only `KJV` from the named `translations` query, while `comparison` returned both. Both home cards and `app/scripts/static.js` use `translations`. The importer, catalog query and renderer all have to agree. | Add a manifest entry for a synthetic partial translation. Both adapters and localized HTML must list the same books, editions and ordering. The comparison link must open a generated chapter with correct language and source credit. |
| New translation in chapters, search, tags and navigation | `app/src/views/reader.js` looks up chapter/search language by four known IDs, and its tag view loops over four IDs. `sourceCredit` has entries for TNP and UBG. In `app/src/queries.json`, `neighbors` uses only KJV and `comparison` orders new sources after its named editions. | Verify metadata-driven language, credit and ordering. Exercise an existing tagged reference, partial coverage and a reference absent from KJV. Keep TR word lookup, TNP styled runs, repeated notes and missing text accurate. |
| Two authors or editions reuse a local work/section number | `load_sources` imports the fixed `WORKS` under `Fathers/Ignatius`. Inserting `Ef` for a second work in the schema failed with `UNIQUE constraint failed: fathers_works.work_id`. The passage PK adds only chapter and ordinal. `works`, `workChapters` and `passage` cannot select an edition. `load_search` labels each literary row `fathers/Ignatius`, and the reader labels the hit Greek. | A Greek and an English edition keep distinct stable keys for the same human reference. Route and search results identify author, work, edition and text language, including a missing section. Bible-only search excludes literature. Test accented Greek queries against both adapters. |
| Existing Ignatius and PDF routes | `app/src/routes.js` maps passages to `Ojcowie/Ignatius/:work/:chapter`. Chapter zero is valid. The static inventory emits both locales and a Polish alias. `Teksty` opens the parallel PDF reader. Its current `literature` route is marked noindex in `app/src/views/html.js` and omitted from sitemaps in `app/scripts/static.js`. | Direct visits to `/pl/Ojcowie/Ignatius/Ef/0/#v1`, its English counterpart and `/Ojcowie/Ignatius/Ef/0/` reach the same passage. Verify Polish/English author catalog discovery and no-JS deep links. Retain locale switching and Back; the standalone PDF tool was retired by owner decision on 10 December 2026. Test sitemap inclusion of public reading routes explicitly. |
| Existing tag and reference semantics | The fixture `Ignatius/Ef0,1` in `tests/test_shared_tag_snapshot.py` is parsed by `load_tags` into `tag_fathers`, then joined on work, chapter, ordinal in `greekTagFathers`. The editor constructs the same prefix. JavaScript and `app/src-tauri/src/github/tags.rs` both validate its grammar. Current tracked tags contain zero Father references, so a smoke run on the real tag alone misses this case. | Retain the fixture's original Markdown, direct passage link and displayed Greek. A second author using `Ef` must resolve independently. Exercise import, view, editor insertion and native validation with the same mapped reference. |
| Download, installation, search and regression checks | `app/src/browser-db-worker.js` verifies one manifest and imports the entire gzip into OPFS by digest. The memory fallback allocates a buffer for the full raw file. `app/src-tauri/build.rs` and `src/lib.rs` embed and verify one whole snapshot. Both adapters read `app/src/queries.json`. The FTS query returns the first 50 hits from one index. `app/src-tauri/smoke.mjs` requires exactly four translations. | Preserve verified offline access to the core. Test optional-edition availability and corrupt/interrupted installs with integrity checks per edition. Assert that the live catalog matches the installed manifests. Keep the pinned core reference exact and give each new edition independent integrity and search coverage. |

## Project growth with explicit assumptions

The following projections use the existing localized renderer and decimal bytes. They describe the additional content after the catalog omissions above are fixed.

**One plain-text Bible.** Use KJV's measured shape as a fixture, with the same 66 books, 1,189 chapters, 31,102 references and 4,150,455 UTF-8 bytes of text. Each verse appears in two chapter documents and two shared comparison documents, one per locale. The additional text alone is therefore at least `4 × 4,150,455 = 16,601,820` bytes before links, markup, aliases, sitemap entries, tags or storage. This exceeds the headroom by **5,186,266 bytes**. The added edition, book and chapter routes contribute `2 × (1 + 66 + 1,189) = 2,512` canonical files and 1,256 aliases under the current policy. Existing comparisons gain content but retain their URLs. A genuinely new distinct reference also gains two comparison pages and its alias. With no new notes or morphology data, the note and Greek occurrence page counts stay constant.

**One literary edition.** Assume one new work with 50 chapter-sized divisions, each containing 2,500 UTF-8 bytes, under an existing author. A candidate design with one page per division and locale, with anchored sections, would add 100 division pages and at least 250,000 bytes of visible text. Two localized work pages would be additional. If the work and division routes received the same unprefixed aliases as historical Ignatius, there would be 51 additional aliases. Alias policy for new URLs is a design input. Existing Ignatius spans seven works and 98 distinct work/chapter pairs, with 95,433 UTF-8 bytes across 205 sections. Those rows give a measured comparison point, independent of the assumed future lengths.

| Illustrative additional library | Added visible-text bytes, lower bound | Amount above current headroom |
| --- | ---: | ---: |
| 10 KJV-shaped Bibles and 100 single-edition works of the size above | 191,018,200 | 179,602,646 |
| 20 KJV-shaped Bibles and 100 such works | 357,036,400 | 345,620,846 |

Recompute the inputs against the rebuilt snapshot with the following read-only query.

```sh
python3 - <<'PY'
import sqlite3
db = sqlite3.connect("file:build/content.sqlite3?mode=ro", uri=True)
print(db.execute("""
    SELECT count(DISTINCT book_id), count(DISTINCT book_id || '/' || chapter),
           count(*), sum(length(CAST(text AS blob))) FROM verses WHERE source_id='KJV'
""").fetchone())
print(db.execute("""
    SELECT count(DISTINCT work_id), count(DISTINCT work_id || '/' || chapter),
           count(*), sum(length(CAST(text AS blob))) FROM fathers_passages
""").fetchone())
PY
```

The larger case adds 20 times the Bible text cost and 100 times the assumed literary text cost. Real licensing, edition alignment, annotations, translation length, division size and metadata affect realized costs. Philo coverage and size require their own per-edition audit.

## What the prototypes establish

The [Pages and library design](pages-library-design.md) records the exact partition of this archive and the results of a local HTTP probe. Two standalone SQLite/FTS fixtures also survived compression, digest verification, reopening and search. Integration with the bundled core is pending. Step 3 of the design must exercise simultaneous installation with distinct edition IDs, corrupt and interrupted updates, rollback, cold offline startup and scoped results from both adapters. Full distributed file verification and hosted timing belong to that implementation and the subsequent staging gate.
