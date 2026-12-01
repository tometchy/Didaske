# Continue the Didaske migration

Read the [current checkpoint](progress.md) first. Use its next task and revision to resume after a model switch. The [roadmap](migration-roadmap.md) defines acceptance and release gates. The [literature requirements](literature-expansion.md) define the expansion the owner approved. The older planning documents describe the starting position of the migration.

To start a fresh session with Sol xhigh, the owner can use this prompt:

> Read AGENTS.md and docs/migration/progress.md. Complete the next available task named in the checkpoint using its specification. Verify its acceptance criteria, update the checkpoint and follow the Git workflow for this checkout.

## First five minutes

1. In the Didaske checkout, read [AGENTS.md](../../AGENTS.md). Run the following from the root. Check for an active build or test before starting another job that writes the same snapshot or Pages output.

   ```sh
   git status --short --branch
   git log -1 --oneline --decorate
   git fetch origin
   git rev-list --left-right --count HEAD...origin/master
   ps -eo pid,etime,comm | rg 'python|node|cargo|WebKit|chrom'
   ```

2. Compare the checkpoint's tested revision with the checkout. Inspect intervening changes in the files relevant to the task. On the laptop, integrate incoming commits on `master` and preserve other people's staged and unstaged work. In a hosted checkout, use the branch and PR workflow in AGENTS.md.
3. If the owner asks for a particular feature or fix, follow that request. For a general request to continue, take the first unfinished task in the checkpoint whose inputs are available. At this handoff it is the [catalog inventory and measurement](catalog-inventory-task.md). Start there even if GitHub App registration, physical devices or publication approvals are pending.

## Expansion work after the inventory

Each row gives a reviewable result. Use the inventory to narrow the next change. Keep the results and unresolved decisions in the checkpoint so a successor can resume at the correct row.

| Work item | Starting point | Evidence needed to finish |
| --- | --- | --- |
| **Measure a growth prototype and decide how to deliver the corpus.** Use the inventory report as input. | Compare the existing snapshot and static generator with the smallest change that addresses the measured bottleneck. Use synthetic fixtures for additional translations and authors. Record assumptions, default offline content, migration from existing URLs/data and recovery after an interrupted update. | Tabulate measured outputs and clearly labeled projections for the illustrative 10–20 translations and 100 substantial works in the requirements. Include served bytes, file count, build time, download and installed size, startup and search latency. Record the chosen approach and the evidence for it in the migration decisions. Bring any required hosting/channel change to the owner with its measured trade-offs. |
| **Make current sources catalog-driven.** Use the resulting design with the existing corpus first. | Trace `data/build/snapshot.py`, `schema.sql` beside it, and `app/src/queries.json`. Give editions and literary passages stable identities. Preserve existing reference keys, including tag ranges. | A fixture adds a Bible translation and a literary author/work by data alone. Baseline sources still pass the independent corpus check. Native and browser adapters return matching results for the same catalog queries. |
| **Unify Literature navigation.** Start with Ignatius and fixture authors. | Adapt `app/src/routes.js`, `app/src/views/reader.js`, both i18n catalogs and `app/scripts/static.js`. Keep the existing PDF reading and comparison tools reachable. | Bible and Literature are distinct entry points. Both locales support author filters and author → work → section navigation. Old Ignatius links and tag references open the same passages, including on direct visits, offline and via Back. Verify static HTML with JavaScript disabled and review phone/desktop screenshots. |
| **Audit and import Philo.** Source research can start independently. Integration uses the catalog and delivery decision. | Follow section 3 of the literature requirements. Pin each source revision, trace per-edition rights and preserve checksums, attribution, CTS references, extant languages and coverage gaps. Use the existing converter and verification conventions. | Account for every candidate work and edition. Two imports of admitted editions agree. Check the named passage fixtures against the source, including numbering differences and fragments. Exercise missing Polish text with the Polish UI. Add independent evidence for the new corpus while keeping the original reference check. |
| **Verify scoped search and expanded distribution.** Use the approved editions and catalog. | Trace the FTS build, the named search query, its native/WASM callers and result links. Exercise collection, author, work and edition filters, Greek forms, English text and Bible-only queries. | The two adapters agree for available content. A partial offline library is labeled as such. Results open the correct edition and section. Repeat the inventory measurements on the expanded deliverable and run full archive verification. Record the M15 staging evidence when that gate is authorized. |

## Separate migration gates

Use the corresponding row when the owner asks for that work or its prerequisites arrive. The checkpoint lists the evidence already collected for each target.

| Roadmap gate | Input needed | Acceptance evidence |
| --- | --- | --- |
| M02–M03, editorial review and redistribution | Editor review of the frozen reference and rights by edition and channel. Use the [corpus guide](../../tests/data/README.md) and [source audit](repository-audit.md). | Record the disposition of the two unmarked definitions (Job 40:6 and Ps 119:1) and rights for each proposed distribution channel. |
| M07, M11–M13, native Notes and shared tags | Registered GitHub App, its public App ID and Client ID, and controlled accounts. Use the [native build instructions](../../app/src-tauri/README.md) and [auth design](github-auth.md). | Exercise real Device Flow, selected repositories, expiry/reauthorization, grant/revoke and the protected-branch PR path. Check conflict recovery with synthetic content. Record outcomes without credentials or private text. |
| M04a, M06, M16–M19, installed targets | Two successive packages with stable identity/profile on the target, device access and the relevant channel credentials when signing is required. | Record package versions and hashes, OS/WebView, synthetic pending payload digest across restart and upgrade, and signed update/recovery evidence per offered channel. Mint already has a development Flatpak upgrade result. Keep simulator, CI and physical-device results individually identified. |
| M15, M20–M21, public site and cutover | Source rights, approved staging, control of domain/HTTPS and the release prerequisites in the roadmap. | Verify actual hosting responses and the full staging deployment against 800,000,000 served bytes and eight minutes. Rehearse rollback and canary. The tag-writer handover needs explicit cutover approval. Retirement follows the observation window. |

## Verification and checkpoint

Run the [checkout validation commands](../../README.md#verify-a-checkout) from the root. The Didaske screenshot runner rebuilds SQLite and Vite, checks the local tag route, then runs CodeceptJS and Playwright against its own loopback server. Its comparison uses `tests/visual/baseline/`. On failure inspect `screenshots/results/` and `screenshots/report/`. Follow AGENTS.md for setup and intentional baseline review.

The migration laptop already has a Playwright Chromium cache. From the Didaske root, the following selects the installed browser for the current lockfile. If a later revision needs a different browser version, use the setup script in the README.

```sh
PLAYWRIGHT_BROWSERS_PATH="$(realpath ../KazdyDzienZJezusem/artifacts/playwright)" \
  env -u KDJ_VISUAL_BASE_URL bash scripts/test-screenshots.sh
```

For static output, build the full archive with `npm --prefix app run build:pages:tar`, then run `python3 app/scripts/check-pages.py --tar`. For installed-reader changes, build and test the current binary using the [native reader checks](../../app/src-tauri/README.md#build-and-check). Keep generated outputs under their ignored build paths. Use the laptop Git or hosted PR handoff in AGENTS.md after the applicable checks pass.

At each milestone and before interruption, update [progress.md](progress.md) with the following information. Keep historical results attributed to their revision.

```text
Tested revision and local changes:
Task and observable result:
Last successful command and evidence (counts, hashes, sizes or timings as relevant):
Failure or missing external input, affected gate:
Decision taken, or specific question for the owner:
Next unfinished task, first file and exact next command:
```
