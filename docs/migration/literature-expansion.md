# Didaske — Literature expansion and scalable corpus architecture

**Status:** Owner-requested requirement; implementation pending.  
**Priority:** Read during the ongoing migration, before finalizing corpus packaging, public site architecture or release/cutover acceptance.  
**Repository:** `tometchy/Didaske` (not the legacy `KazdyDzienZJezusem` repository).  
**Suggested permanent path:** `docs/migration/literature-expansion.md`.

The [Pages and library design](pages-library-design.md) applies these requirements to the measured Didaske checkout. It includes a pinned Philo inventory, the proposed URL and package contracts, and the next implementation task.

## 1. Owner decisions (requirements, not optional ideas)

- Didaske is a growing Bible and literature reader, not a closed collection of today's texts. It must accommodate many more Bible translations, editions, books and authors. An implementation that implicitly assumes the current collection is final is incorrect and must be corrected.
- Merge the existing Literature and Church Fathers categories into one Literature area. Keep Bible and Literature separate as top-level reading categories (Polish: **Biblia**, **Literatura**). Preserve unrelated features and existing Bible navigation.
- Literature opens an author catalog, initially Ignatius of Antioch and Philo of Alexandria. Selecting an author opens their works; selecting a work opens its text and navigable divisions.
- Users can filter the author catalog by all, Christian and non-Christian literature. Ignatius is Christian; Philo is a Jewish/Hellenistic author, not a Christian, Church Father or canonical biblical author. The filter is metadata-driven, not a hardcoded author-specific menu. Permit additional classifications/unknown values later without mislabeling works.
- Add all available, legally redistributable works of Philo, not just extracts about Logos. Provide original Greek where extant and available translations, initially English; add Polish when a suitable licensed edition is available. If only a translation or fragment survives, identify that fact. Missing content is not silently synthesized or presented as the original.
- Continue to share functionality between web and installed readers. Preserve offline reading/search and stable, shareable URLs; new content must not require a separate application. Do not lose existing citations, bookmarks, Notes, or links.

## 2. Migration safety and mandatory agent handoff

Read `AGENTS.md`, the relevant PR ADR under `docs/adr/`, `docs/migration/migration-roadmap.md`, `docs/migration/repository-audit.md` and `docs/migration/pages-measurement.md`. Fetch current Git state and inspect concurrent changes and CI; do not assume the observed revision remains current.

**Make this requirement discoverable in the repository:** add a short mandatory-read reference to this document in `AGENTS.md` and link it from the historical ADR records and roadmap, without replacing existing requirements. Suggested text:

> Before finalizing migration architecture or release acceptance, read `docs/migration/literature-expansion.md`. The corpus must support many additional Bible translations and literature authors. Verify that hosting, storage, offline delivery, search and page generation scale without a fixed-corpus assumption. Preserve the existing migration gates and record the selected approach and measured evidence in the PR ADR.

The migration agent must assess the architecture implication now, even if the full Philo import is scheduled after other migration work. Record a concrete decision, owner-requested requirements, evidence, remaining tasks and blockers. Do not treat scalability as an optional future feature or silently close the migration without documenting the dependency and agreed resolution. A source acquisition or UI task can be split into independently testable PRs; an architectural incompatibility with corpus growth must be addressed as part of the migration design.

- Work from the current Didaske default branch on a `codex/...` branch and submit a pull request from any environment. Do not merge or deploy without authorization.
- Preserve the original source checkout and production service, existing migration baselines, source integrity evidence and release gates. Do not modify DNS, Cloudflared, store/signing setup, publishing workflows or private Notes merely to add literature.
- Do not overwrite concurrent migration edits. Integrate documentation references carefully; keep historical measurements as historical measurements, not claims about the expanded build.

## 3. Philo sources and reproducible import

Primary candidate: OpenGreekAndLatin First1KGreek, Philo Judaeus (`tlg0018`). The project catalog includes both Greek editions (`grc`) and English versions (`eng`); source inventory and license must be checked per edition. These are acquisition links, not files already imported into Didaske.

- Project catalog: https://opengreekandlatin.github.io/First1KGreek/
- Machine-readable catalog: https://github.com/OpenGreekAndLatin/First1KGreek/blob/master/catalog.json
- Author corpus candidate: https://github.com/OpenGreekAndLatin/First1KGreek/tree/master/data/tlg0018
- Repository and license: https://github.com/OpenGreekAndLatin/First1KGreek
- License file: https://github.com/OpenGreekAndLatin/First1KGreek/blob/master/license.md
- Example Greek edition: https://scaife.perseus.org/reader/urn:cts:greekLit:tlg0018.tlg001.1st1K-grc1:1
- Example English edition: https://scaife.perseus.org/reader/urn:cts:greekLit:tlg0018.tlg001.1st1K-eng1:1

Use the source's TEI XML and CTS identifiers. Verify source version, edition and translator (including C. D. Yonge where applicable), TEI header rights and attribution. First1KGreek is a CC-licensed project; confirm the exact license and any per-edition conditions before redistribution, including attribution/share-alike where applicable. Do not assume that modern Polish translations are public domain. Preserve notices in the repository and all release channels. If additional extant works (including Armenian transmission or fragments) are not present in the source, record them explicitly and look for legitimate alternative sources. Do not claim a complete corpus until coverage has been audited.

Implementation steps:
1. Enumerate the author group from the pinned source commit and generate an inventory of works, editions, languages, section counts, rights, and gaps. Store checksums and source provenance. Select editions deliberately if duplicate versions exist.
2. Import through a deterministic reusable converter (not hand-copied excerpts). Preserve source hierarchy, books and sections, numbering, Greek accents, punctuation, notes and edition metadata as applicable. Preserve original raw source according to repository conventions and license. Never fetch mutable upstream text during normal application runtime.
3. Test alignment between language editions using actual section references, not array positions or invented verse numbers. If numbering differs, record mappings; keep gaps explicit. Do not force paragraph-based literature into Bible verse semantics.
4. Provide localized author and work titles; UI language and text language are independent. If the selected Polish text is unavailable, clearly offer Greek/English instead. No unreviewed translation must be identified as a published translation.

Useful verification fixtures (not an exhaustive catalog):

| Work | CTS work identifier | Reference |
|---|---|---|
| De opificio mundi | tlg0018.tlg001 | §24 |
| De Cherubim | tlg0018.tlg003 | §127 |
| De confusione linguarum | tlg0018.tlg013 | §§63, 146–147 |
| Quis rerum divinarum heres sit | tlg0018.tlg015 | §§205–206 |
| De somniis | tlg0018.tlg019 | I.228–230 |
| Quaestiones in Genesim | Resolve from audited sources | II.62; distinguish surviving Greek quotation and other transmission |

## 4. Generic catalog and reader design

Use the existing model, SQLite and shared renderer wherever possible; inspect implementation before selecting exact tables/paths. Prefer a small explicit manifest-driven model over author-specific conditionals or a parallel reader.

Conceptual entities (names illustrative, not a mandate to replace existing schema):

- Collection/type: Bible or literature; for Bible, canon/book and versification metadata as appropriate.
- Author: stable identifier, localized display names, classification and optional dates/description.
- Work: stable identifier, author(s), titles, reference structure, source identifier, ordering.
- Edition/translation: stable identifier, work/corpus, text language, editor/translator, revision, rights and provenance.
- Passage: stable edition-specific identifier and structured source reference; optional alignment to corresponding passages in other editions.

Add content via data/manifests, not new routes or code branches per author/translation. Preserve the existing Bible-specific grammar/dictionary/verse comparison functionality; extend generic search and navigation rather than weakening it. Support multiple authors and works, Bible translation catalogs and future language additions; do not hardcode the current four translation count in application logic or tests intended to validate scalability. Retain appropriate baseline counts in historical integrity fixtures.

Navigation follows Bible → books grouped by testament → chapters → passage and Literature → author (filterable) → work → chapter or section. Show the selected edition's contents immediately and offer an edition picker above the contents and passage. Remember the Bible translation and each work's edition in the reader profile. Change editions at the same chapter or division when present. Preserve the existing routes for Bible, Ignatius and any published literature, using stable aliases or redirects if needed. Explicit passage and edition URLs keep their intended edition. Links must work on direct visits, new tabs, native offline navigation and browser back/forward. Keep localized UI text and language metadata separate. Keep existing modal/dock conventions for contextual details.

Search: use the existing FTS/query interfaces where possible. Add a clear collection/source/author/work/edition filter; Bible-only search must stay Bible-only when requested. Preserve Greek Unicode search and current query syntax. Rank results in a way that does not confuse similarly named works or translations. Native SQLite and browser SQLite/WASM should agree for the installed/available corpus. Keep content and metadata separate from private user data; do not change Notes storage or authentication.

## 5. Scalability is a migration architecture requirement

### Observed constraints (verify against current checkout)

The existing checkpoint documents a 150,618,112-byte SQLite snapshot and a full Pages build of 488,133 files / 788,552,794 bytes, against the project's 800 MB budget. These are earlier baseline measurements, not a measurement of Philo or of the latest build. The budget is nearly exhausted even before substantial expansion. GitHub Pages also has a published-site limit of 1 GB (https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

The problem is not only the size of the source texts. Static pages and localized copies, per-verse comparisons, per-token dictionary/detail pages, indexes, SQLite artifacts, build times, cache invalidation, download size and number of files may multiply as texts are added. Measure the actual contribution of each artifact category; do not assume Philo necessarily exceeds the limit or that compression alone solves the problem.

### Required outcome

There must be a practical path to adding many translations and substantial literature corpora without hitting a fixed total-content ceiling tied to one published site, one initial download, or a combinatorial page-generation scheme. The application must keep its simple architecture, existing public usability, directly addressable links, offline behavior and reliable source integrity. Do not simply raise the 800 MB budget, strip existing content, remove deep links, sacrifice offline access, or abandon GitHub Pages unilaterally.

### Investigate and select the simplest measured approach

The following are candidate techniques, not prior authorization for a hosting change or mandatory separate databases:

- Measure the full current build by artifact type and corpus. Check whether equivalent content is duplicated across locale variants, detail pages, HTML and database artifacts. Share language-neutral data and assets wherever compatible with static no-JS reading.
- Keep existing public pages and URLs. For new content, prefer a bounded static page strategy (work/chapter/section rather than multiplying all combinations), generated detail routes or shared templates only if compatible with no-JS/direct-link/SEO requirements. Explicitly document any trade-offs; no silent regression. Avoid materializing every pairwise combination of Bible translations.
- Evaluate a small versioned catalog/manifest plus immutable, checksummed content packages, partitioned by translation/author/work or meaningful collections. Keep the current single SQLite snapshot if it suffices; introduce separate SQLite packages or a unified local cache only if measurement justifies it. Reuse FTS and query adapters. Ensure packages can be downloaded once, used offline and updated independently, with atomic install/recovery, integrity checks, version compatibility and clear offline availability. Do not delete user data when packages change.
- If a single Pages origin cannot support expanded content, evaluate distribution across independent static origins or inexpensive object storage/CDN (including hosting/download limits, CORS, licensing, costs and link stability). Keep the user-facing public origin stable where feasible. A hosting or release-channel change requires explicit owner approval and an updated migration/release decision. Avoid vendor-specific assumptions; keep storage simple and portable.
- Keep search scopes explicit for downloaded versus not-yet-downloaded content. Do not report a partial local search as a complete corpus-wide search. Preserve search capability for the current offline bundled corpus; agree on the default content delivery policy for future packages, especially mobile.
- Reuse existing integrity manifests and build tooling; no unnecessary service, database engine or custom framework. Prevent all-or-nothing download/update of growing corpora where practical. Consider OPFS quotas, mobile storage, build/deploy times and install/upgrade recovery.

Document the chosen architecture and why simpler alternatives suffice or fail. Include a migration plan from the current snapshot and static routes, not just a greenfield proposal.

## 6. Acceptance and validation

- [ ] Bible and Literature navigation; separate canonical/noncanonical areas; PL/EN authors, categories and filters; Ignatius and Philo author/work/section navigation; old Ignatius links still resolve.
- [ ] Inventory and source hashes for imported Philo works/editions; original text/translation licensing and coverage report; deterministic import and preserved references; tests for missing sections and edition alignment.
- [ ] Greek and English literature search; existing Bible search, comparison, morphology, footnotes, modal/dock, private Notes and bookmarks unchanged. Test direct URLs, offline operation, desktop and mobile layouts.
- [ ] Add a synthetic third author and additional Bible translation by data/manifest alone (without changes to renderer, routes or per-author logic); test independent edition/version and missing-language handling.
- [ ] Measure baseline and expanded data size, static output size/file count, build/deploy time, startup/download, installed size and search latency. Model a larger library (e.g. 10–20 additional Bible translations and 100 substantial literary works, illustrative test scale, not a product cap). Use synthetic or licensed fixture data. Show linear/bounded growth where feasible; identify and remove or cap any combinatorial growth.
- [ ] Demonstrate the selected architecture remains within the existing publishing budget or present an approved alternative distribution plan with actual measured evidence; do not declare release readiness while the known scalability dependency is unresolved.
- [ ] Preserve independent original-corpus checks; add separate verification for new corpus rather than weakening reference fixtures. Require the following commands against the actual current PR in GitHub Actions (optional local equivalents): `python3 -m unittest discover -s tests`, `python3 data/build/snapshot.py`, `python3 tests/data/check-content-integrity.py`, `node --test tests/data/integrity.test.mjs`, `npm --prefix app test`, and `env -u KDJ_VISUAL_BASE_URL bash scripts/test-screenshots.sh`. Check the current README for updated commands and test prerequisites. Require applicable hosted native builds and full Pages measurement/verification. Review intentional screenshot changes before updating baselines; rerun normal comparison. Preserve release gates.
- [ ] Update the relevant PR ADR under `docs/adr/` with revision, measurements, last successful validation, exact failures, architecture decision and concrete next steps. Separate implementation readiness from publication approval.

## 7. Recommended sequence for the next agent

1. Save this document under the suggested permanent path and add mandatory links to `AGENTS.md`, the relevant ADR and roadmap. Inspect current migration work and communicate the scalability requirement before finalizing architecture.
2. Assess and measure existing build/catalog bottlenecks. Write the corpus growth architecture decision and validate a small prototype on an isolated branch; resolve any necessary owner decisions before a hosting/release change.
3. Implement generic Literature author catalog and route compatibility with existing Ignatius content. Add tests.
4. Acquire and audit Philo corpus, implement importer, add all verified editions, search, reader and integrity tests. Measure expanded output; adjust architecture as required without compromising migration acceptance.
5. Review the final change against current mainline, run all applicable tests, create PR(s), report limitations and remaining work. Do not merge/deploy without authorization.

## 8. Handoff provenance / unresolved work

This document records the owner's feature request and architectural correction. It is not evidence that these changes have been implemented. Attempts from the chat environment to clone Didaske failed with DNS resolution errors; creating an isolated GitHub branch was rejected with HTTP 403 (Resource not accessible by integration). No code, corpus or migration files were changed; no upstream Philo XML has been downloaded or audited. The acquisition URLs and example CTS identifiers were checked against the public First1KGreek catalog. The exact final schema, package boundaries and hosting strategy remain engineering decisions to validate against the current repository and owner requirements.

## Implementation reconnaissance (verified against master 552fc6548a4c76a9f916c1746667e52271c79cc0)

The initial corpus is not fully extensible yet. The following specific locations were read from the repository and must be addressed, not merely assumed to work:

- `data/build/snapshot.py:18–23` defines source metadata in code; replace fixed corpus assumptions with validated source manifests/registry. Lines 91–93 import works from `Fathers/Ignatius`; lines 156–165 parse Ignatius-specific tag references; line 175 indexes father passages under the fixed source ID `Ignatius`. Generalize import, reference resolution and FTS together, retaining legacy references and existing text exactly.
- `data/build/schema.sql:13–14,18` models `fathers_works`, `fathers_passages` and `tag_fathers` without an author/edition dimension. Introduce stable author, work, edition and passage identities and compatibility mapping (including tags) before importing Philo. Do not overload the Bible verse model or classify Philo as a Church Father.
- `app/scripts/static.js:46` enumerates separate `literature`, `fathers` and `author` routes, and lines 52–53 already enumerate Bible translations from a query. Preserve that data-driven behavior; enumerate authors and works from the same authoritative catalog for both locales and keep old URLs resolving. Line 136 enforces the 800 MB Pages budget: measure growth before deciding which pages/data to materialize. Do not silently remove the budget or existing directly addressable features.
- `app/src-tauri/smoke.mjs:77–79` explicitly asserts exactly four translations. Replace the product-wide fixed count with an assertion against the declared catalog plus named baseline editions; retain exact fixed counts only for deliberately frozen fixtures. Apply the same distinction to integrity tests and golden reference archives: validate all imported data and preserve independent baseline checks.

Next step on a full checkout: run `git status --short --branch`, inspect current migration commits, read AGENTS.md and the relevant PR ADR, consult the existing hosted baseline checks (optional local diagnostics), then implement the catalog/schema/import migration with compatibility tests before UI and Philo data changes. Verify against the original source editions and both native and web readers. Full checkout in the documentation session was blocked by DNS (`git ls-remote https://github.com/tometchy/Didaske.git HEAD`: Could not resolve host: github.com); the GitHub API now permits documentation writes. No source code or imported corpus changes were tested or committed. Do not mark the feature complete based on this reconnaissance.
