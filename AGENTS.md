# Didaske implementation workspace

Read `docs/migration/progress.md` before resuming. Update it at each milestone with the last verified command, remaining work and blockers so interruptions never lose project state. Follow the dependency and release gates in `docs/migration/migration-roadmap.md`. Work in this repository. Preserve the source checkout and its production service.

After reading the checkpoint, use the [continuation guide](docs/migration/continue.md) to locate the active task, its acceptance criteria and verification commands.

Rate limits can interrupt a session without warning, and Rider can crash at any time. Keep `docs/migration/progress.md` current throughout the task. Record the revision, changes, last successful validation, failures, decisions, running jobs and their log locations, and the next concrete command. Update it when starting long-running work and when each result arrives. When the conversation context grows large, update the checkpoint and compact the conversation. On resumption, read the checkpoint and inspect Git, running jobs, and their logs before repeating work. Keep credentials and private note contents out of checkpoints.

This is the standalone Tauri 2 and static web repository. The Git and reader conventions below apply here. The legacy ASP.NET, Redis, Compose, GtdSystem and Cloudflared service belongs to the source repository. Didaske screenshot checks run against a fresh Didaske build in GitHub Actions (or an optional development checkout), never against production. Preserve historical baselines separately. Publishing Pages, signed packages, data releases and switching the domain require the respective migration gates.

Read `docs/migration/literature-expansion.md` as an owner-approved requirement before making corpus, catalog, search, route, packaging or public-site architecture decisions. Didaske must support a growing library of Bible translations and literary authors and works; do not assume the initial corpus is final. Preserve migration gates and existing source content.

# Agent Guidelines

- Publish all repository changes through a pull request and give the owner its direct URL. Preserve unrelated staged and unstaged work.
- When the task includes an authorized merge or deployment, follow it through all applicable post-merge checks on the default branch and verification of the running feature. The task is not complete if a failure attributable to the change remains: diagnose and fix it within the authorized scope and verify green checks on the resulting default-branch revision. Record blockers requiring owner input and the last verified result. Preserve all merge, publication and safety gates.
- Document every failed Playwright screenshot comparison relevant to the pull request directly in the PR description, with a concise one-line description immediately above a single three-column table in the order Before | Diff | After. Place the original color-highlighted Playwright Diff PNG in the middle column and link its source CI run in that column's heading. Identify the view, language and viewport; preserve separately all relevant failures across locales and viewports, including indirect or unexpected changes. Flag unexplained differences for review, and label missing references, actual captures or diff evidence explicitly. Limit this visual evidence to failed assertions at the configured Playwright tolerance; do not generate additional diffs below that tolerance. Calibrate the tolerance to catch meaningful regressions, never weaken it merely to obtain green checks, and keep the complete required visual suite. Review affected baselines before accepting changes. Use actual CI-generated PNGs, not recreated images. The automatic publisher (see `docs/migration/visual-evidence.md`) archives failing comparator PNGs on a separate evidence branch and updates only its managed description section without AI; retain reviewed captions. Link Before to the immutable PR merge-base PNG and After to the immutable latest PR head PNG when the exact blob hashes match the original failing comparison; otherwise label the archived test reference or failed actual explicitly. Pin Diff to the immutable evidence commit. Do not use moving branches, GitHub blob pages or expiring artifact URLs for embedded images. Verify the referenced files exist; report missing evidence rather than inventing it. Omit additional passing comparisons, not failed ones. This evidence requirement does not waive normal CI checks or justify accepting regressions.
- Do not treat sudden changes in staged files or commits as an agent error. The user may stage or commit files while a session is still in progress.
- Keep repository content in English, even when the conversation is in Polish.


## Didaske reader conventions

- Use **Didaske** as the product name in both languages. The planned public origin is `https://didaske.com/`. Resolve public links through the shared application configuration.
- Use modal-first navigation for contextual reading details, including footnotes, word grammar, dictionary entries and verse comparisons. A click or keyboard activation opens the detail over the passage. Every detail modal must have a visible, localized **Open full page** link to a dedicated, directly addressable view showing the same information. On Pages, TNP notes and Greek word analyses use fragments on the verse comparison, and literary notes use fragments on the division. Use that URL as the trigger's real link so direct visits, opening in a new tab and reading public details without JavaScript work.
- Let the reader dock the open detail on the **left, right, top or bottom**, move it to another edge, undock it or close it. Keep the chosen detail visible while the reader scrolls or opens another passage in the same tab. Docking releases the modal focus trap and makes both the reading area and the panel keyboard accessible. Preserve the reader's place and keep other tabs independent.
- Preserve TNP editorial markup from the source EPUB. Link each printed footnote marker to the corresponding note, including repeated markers that refer to the same explanation and render the words of Jesus in bold over exactly the marked spans. Check the text, note associations and bold boundaries in both UI languages.

# Codex instructions

## Required technical verification before merge

- GitHub Actions is the authoritative source of technical verification for PR readiness. Read the [CI verification audit](docs/migration/ci-audit.md) for the actual command, platform and exception matrix. Local builds and tests are optional for development, faster feedback and diagnosis; inability to run them locally is not a blocker when the equivalent required checks have actually passed in GitHub Actions for the current PR.
- Require the `PR verification complete` check in [Verify pull request](.github/workflows/pr-verification.yml) and all seven verification groups (reader/corpus, installed desktop, Pages, Android/iOS, postmarketOS, signing rehearsal and web performance/SEO). Inspect the actual latest run, matrix jobs and results, including the normal visual comparison; never infer readiness from a previous commit, a missing or skipped check, an aggregate icon alone or a planned run. Verify the current PR head and integration with the latest default branch; update the branch without rewriting history and verify again when the base advances.
- Every PR starts Draft and remains Draft while any task is unfinished, required test is pending, missing, skipped, cancelled or failing, merge conflict exists, or another applicable requirement is blocked. The agent must mark it Ready for review when all requirements pass and the owner can safely merge. Non-draft is an explicit readiness signal, not authorization to merge. If readiness is lost, return the PR to Draft and report the reason.
- Require both Lighthouse profiles to pass the versioned [web regression budgets](scripts/web-performance-budget.json) for the latest integrated PR and after an authorized merge. Inspect score, timing, accessibility, SEO and payload regressions; never raise thresholds or drop routes merely to obtain green checks. See [web performance](docs/migration/web-performance.md). Lab metrics do not replace functional/visual checks or production field data.
- Keep CI equivalent to the local automated verification suite. New or changed automated checks must have a CI equivalent; do not silently filter required checks, weaken assertions, change visual tolerances to hide failures, or use `continue-on-error` to obtain a green gate. Test the actual checkout. Preserve the independence and completeness of the frozen corpus reference and the existing publication budgets.
- Physical device tests, human screenshot/editorial review, redistribution rights, real account/permission trials, protected signing, deployment and other unavailable CI resources remain separate requirements when applicable. Explicitly document each outstanding gate and its consequence. A green PR cannot qualify an untested device, approve redistribution, replace real release evidence or authorize deployment. A future release-only gate unrelated to the PR does not block unrelated technical changes; applicable acceptance blockers do.

## Screenshot checks and visual evidence

- The required hosted comparison runs `env -u KDJ_VISUAL_BASE_URL bash scripts/test-screenshots.sh` after preparation with `bash scripts/setup-visual-tests.sh --with-deps`. It rebuilds SQLite and the frontend, starts an isolated loopback server, verifies the tag route, runs CodeceptJS and Playwright in both UI languages and desktop/phone viewports, then cleans up. Do not use production, a previously started app, containers or a Redis dump for this check.
- The same commands are available for optional local diagnosis. Run from the repository root; omit `--with-deps` only when Chromium system dependencies are installed. Local failure caused solely by unavailable environment resources does not invalidate equivalent passing hosted results.
- Failed comparisons, missing baselines, incomplete test execution or failed hosted setup block readiness. Do not update baselines simply to obtain green checks. For intentional UI changes, review actual affected PNGs, commit the exact generated captures as appropriate, embed the immutable Before / Diff / After evidence as specified above, and verify a subsequent normal CI comparison without `--update-snapshots`.
- Report the exact checked revision, run URL and results. On failure inspect the generated `screenshots/results/` and `screenshots/report/` artifacts. Passing tests do not authorize merging or deployment.

## Git and pull request workflow

These rules apply to laptop and hosted checkouts.

1. Fetch the latest remote state before making changes. Start a `codex/<short-description>` branch from the current remote default branch.
2. Preserve local and remote history and unrelated staged and unstaged work. Use an isolated worktree if needed to leave the user's working branch intact.
3. Implement and commit only task changes. Optional local checks can accelerate development; publish the task branch and open a Draft PR targeting the default branch so the complete hosted verification can execute.
4. Check the remote default branch before publishing and before declaring readiness. Integrate incoming changes without rewriting shared history and verify the resulting revision in CI.
5. Inspect the complete GitHub Actions results for the latest PR head, review required visual evidence and applicable manual gates, fix failures and resolve conflicts. Record actual verification and limitations in the PR description and checkpoint.
6. Verify the PR is open and targets the correct repository and branch. Mark Ready for review only after all requirements pass; otherwise leave or return to Draft. Give the owner the direct PR URL and the actual validation results.
7. Leave merge and release to the owner unless explicitly authorized. Follow the Didaske migration gates for deployment, preserve the legacy service, and verify post-merge checks and related functionality until green after any authorized merge.

## Safety

* Never force-push to `master` or `main`.
* Never rewrite shared branch history.
* Never expose credentials, tokens, secrets, environment variables containing secrets, or authentication files.
* Do not modify CI/CD workflows unless the task explicitly requires it.
* Do not merge pull requests or deploy changes unless explicitly instructed.
