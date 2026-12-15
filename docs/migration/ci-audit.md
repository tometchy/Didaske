# CI verification audit

Audited base: `fa18ba16107e026e7d01c85816dc0422929cff3f` (15 December 2026). This report records the original commands, their hosted equivalents and the successful first complete verification. The local repetition requirement is retired by this PR after that demonstrated parity; the final integrated revision must still pass before the PR is ready. No product test, screenshot baseline, screenshot tolerance, corpus budget or release permission is removed.

## Inventory and execution matrix

| Local procedure / source | Before this PR | CI equivalent / platform |
| --- | --- | --- |
| `bash scripts/setup-visual-tests.sh --with-deps` | verify, all PRs/pushes | Same command, Ubuntu 24.04, Python 3.12, Node 24, pinned Chromium and fonts |
| `python3 -m unittest discover -s tests` | verify, all PRs/pushes | Same discovery: Android release, input conversion, Family 35, Perseus Greek, Greek supplement, literature import, shared tags |
| `python3 data/build/snapshot.py` | verify, pages, native preparation | Same builder with SQLite full integrity, FK and FTS checks; also compare actual DB SHA-256 across the two reader builds |
| `python3 tests/data/check-content-integrity.py` | verify and pages | Same independent frozen corpus verifier, 60-second watchdog, exact rows, tags, note/bold boundaries, FTS and added editions |
| `node --test tests/data/integrity.test.mjs` | verify | Same injected corruption regressions |
| `npm --prefix app test` | verify | Same pretest literature builder and all eight reader test files: downloads, Greek, Notes sync, reader loading, reader, search, shared tags, tar |
| `python3 data/build/literature.py` | npm pretest, native and static build | Same import/SQLite validation; compare DB SHA-256 across pretest and static build |
| `env -u KDJ_VISUAL_BASE_URL bash scripts/test-screenshots.sh` | verify | Exact fresh-checkout runner; rebuild core and literature, Vite sample, fresh loopback port, tag canonical, CodeceptJS scenarios and complete Playwright suite |
| CodeceptJS `tests/specs/*.cjs` | screenshot runner | Same config and fixtures, Chromium, both PL/EN; no filtering |
| Playwright `tests/visual/**/*.spec.cjs` | screenshot runner | All projects and tests, 1280×840 desktop and 390×844 touch phone, PL/EN cases, no-JS/direct links, snapshots, database, reader, search, updates, tags, offline outbox, loading, layout. Reject focused tests, skipped results, flaky/unexpected tests and empty or unequal project results. Existing maxDiffPixelRatio 0.001 unchanged |
| `node app/store-listings/check.mjs` | mobile and Android release, mobile PR path filtered | Reader and mobile/signing CI; four store locales |
| `appstreamcli validate --no-net app/store-listings/flathub/*.xml` | documented local only | Reader Ubuntu installs appstream and runs exact command |
| `python3 scripts/measure-corpus-packages.py` | optional architecture experiment, local | Reader CI; synthetic edition/package round-trip, FTS, hashes and measurements; no invented performance threshold |
| `npm --prefix app run build` | screenshot runner | Same sample frontend + static build; fresh isolated HTTP server |
| `npm --prefix app run build:pages:tar` and `python3 app/scripts/check-pages.py --tar` | pages all PRs/pushes | Same full archive, member/path/digest/sitemap/fragment/locale/database checks and unchanged 800,000,000-byte / 480-second generation gates |
| `python3 scripts/measure-pages-split.py --probe` | local architecture experiment | Pages CI, exact archived samples through local two-origin router plus missing-route check |
| `npm --prefix app run build:pages:preview`, `python3 app/scripts/check-pages.py`, `node app/scripts/measure-site.js` | local directory mode and sampling | Pages CI, full directory mode and checks; separate measurement artifact. Different output writer merits one additional render; production tar and budget result remain separate |
| `node app/src-tauri/prepare.mjs`, `npm --prefix app run build:native` | native build hooks, mobile, musl | Same shared native preparation and frontend on actual build targets |
| `npm run tauri -- build --no-bundle`, executable `--self-test` | native all PRs/pushes | Ubuntu x86_64/ARM64 and Windows x86_64/ARM64; Windows PE check; actual embedded DB extraction, repair and read-only queries |
| `xvfb-run -a dbus-run-session -- node app/src-tauri/smoke.mjs ...` | native Linux matrix | Same installed WebView driver on both Linux architectures; upload actual native captures |
| `cargo test --locked --manifest-path app/src-tauri/Cargo.toml --lib` | native four-target matrix | Same tests including account/Notes/tag contracts |
| `cargo test --locked --manifest-path app/src-tauri/Cargo.toml --features standalone-updates --lib` | native Windows x86_64 only; Linux protected release only | Linux x86_64/ARM64 plus existing Windows x86_64 Common Controls workaround; not a standalone-update channel on Windows ARM64 |
| `app/src-tauri/flatpak/package.sh`, install and `flatpak run --branch=dev com.didaske.Didaske.Dev --self-test` | native Linux | Same GNOME 51 development bundle and sandbox on both architectures |
| Development AppImage bundle and `--self-test` | native Linux | Same actual bundle, extract-and-run on both architectures |
| Development NSIS bundle, architecture and self-test | native Windows x86_64 | Same build and binary checks plus silent installation and installed executable self-test |
| Android debug APK/AAB, ABI and debug signature | mobile PR path filter; master/manual | Every PR plus master/manual, Ubuntu, ARM64 SDK/NDK and Java 21 |
| iOS unsigned simulator build, ad-hoc sign, install and launch | mobile PR path filter; master/manual | Every PR plus master/manual, macOS 15, detected simulator architecture |
| postmarketOS dynamic musl ARM64 build, ELF interpreter and self-test | workflow-only PR path filter; master/manual | Every PR plus master/manual, ARM64 Ubuntu runner + Alpine 3.24 container |
| Desktop disposable updater key, catalog signing/verification, tampered asset rejection | release-check path filter/manual | Every PR and master/manual, Ubuntu with minisign; fixture packages, no real production keys |
| Android release APK build, disposable certificate, `android-release.sh` and `verify-android-release.py` | release-check path filter/manual | Every PR and master/manual, Ubuntu, real ARM64 release APK and ephemeral key; no publication |
| Protected desktop signing, packaged standalone self-test, catalog/asset signature and anonymous release download verification | desktop-release after successful master reader run, flags and protected environment | Unchanged release-only procedure; requires actual authorized keys and real GitHub Release, not PR CI. The PR rehearses signing with fixtures and tests the compiled updater code |
| Actual Pages deployment and current-master freshness check | master push / authorized manual publication only | Unchanged wrapper: verified tar, fresh master, protected Pages deployment. PR produces an artifact only |
| `python3 tests/data/export-reference.py --output build/new-reference.zip` | local candidate reference creation | Not an acceptance test: editorial operation requiring reviewed changed records; CI never replaces frozen reference |
| Source acquisition/preparation scripts (`fetch-philo.py`, `prepare-greek-polish.py`, `prepare-greek-supplement.py`, `greek-perseus.py`, legacy topic regeneration) | manual source maintenance | Import/normalization contracts and committed pinned inputs checked by Python and corpus verifier. Acquisition/editorial generation is not a PR gate and must not overwrite reviewed sources or fetch mutable upstream text during verification |

## Trigger and completion contract

`pr-verification.yml` is the only ordinary PR entry point for these six reusable verification workflows. It runs on open, synchronize and reopen, including Draft PRs, without path filters or production secrets. The final **PR verification complete** job uses `always()` and requires all six dependency results to be exactly `success`; skipped, cancelled or failed workflows cannot be accepted. Individual job steps still distinguish platform-specific work (e.g. Linux vs Windows) and publication-only steps. On master, existing separate workflows continue to run; release rehearsal additionally runs on master. The reusable Pages builder avoids duplicate tar builds on PRs and keeps the existing publication wrapper restricted to master. The production desktop workflow remains separate.

The aggregate check must be present on the latest PR head (and current merge result), not simply inferred from a green icon or a previous run. Inspect matrix jobs and steps, actual test results, reviewed screenshot evidence, open conflicts and any manual acceptance requirements. The base branch was reported unprotected; branch-protection read returned 403 and rulesets were empty. A repository administrator can require the aggregate check and up-to-date branches in GitHub settings; do not claim server-side enforcement until configured. No settings have been changed.

## Separate requirements, not replaceable by green PR checks

- Actual physical-device launch, touch, offline behavior, installed WebView/profile and pending IndexedDB/Notes persistence through two versions: Mint, X13s, Pixel, Windows, Android, provisioned iPhone as applicable (M04a/M06/M16–M19). The Linux hosted smoke and iOS simulator do not qualify real devices or all native UI paths.
- Real GitHub App Device Flow and grant/revoke/repository permission tests using controlled accounts and synthetic content (M07/M11–M13); no private Notes or credentials in PR CI.
- Source/editorial and redistribution-rights review, intentional visual differences reviewed by a person using actual generated PNGs and immutable Before/After links. No product UI or baseline change in this audit.
- Production signing, store enrollment, Flathub acceptance/lint for a future production manifest, actual public releases, HTTPS, domain and Pages response/redirect/staging upload and deployment duration, public anonymous asset verification, rollback/cutover and owner approval (M15–M21). The 480-second CI check covers generation, not external deployment time.
- Live two-version standalone update/install/recovery with actual signed production channel and profile preservation is distinct from fixture tamper/version contracts and development installation. Unimplemented future migration acceptance tests must not be reported as passed.

## Verified adoption evidence

[Hosted run 49511849716](https://github.com/tometchy/Didaske/actions/runs/49511849716) on `db991edb4ba1a000ef196b32c29d822248019507` completed successfully: all 11 verification jobs and the aggregate gate passed (12/12). The reader job reported 26 Python tests, four CodeceptJS scenarios and 112 Playwright tests (56 desktop, 56 phone), both rebuilt SQLite digests matched, AppStream validation succeeded, and the synthetic package experiment passed. Both Pages formats verified 114,872 indexed pages (57,436 per locale), 769,061,874 served bytes, tar generation 77.642 s and directory generation 79.476 s; the split-origin probe performed 10 HTTP checks. All four native targets, Android debug and release signing, iOS simulator, musl ARM64 and desktop signing rehearsal passed. The aggregate job explicitly reported success for all six groups. The final Pages freshness check is moved after directory verification so the extra build cannot leave a stale publication decision. The owner-requested AGENTS.md policy and current documentation are now updated. This PR remains Draft until the final revision's complete CI succeeds. No product visuals changed; existing comparisons remain required.

Policy: GitHub Actions is authoritative for technical PR verification. Local runs are optional for development/diagnosis; missing local resources are not a blocker when the equivalent latest-head CI checks passed. Draft means unfinished, failed, running, conflicting or blocked. The agent marks Ready for review only after all technical and applicable separate requirements pass. No merge without owner approval; after an authorized merge verify master and repair related failures until green.
