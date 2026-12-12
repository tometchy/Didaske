# Didaske implementation workspace

Read `docs/migration/progress.md` before resuming. Update it at each milestone with the last verified command, remaining work and blockers so interruptions never lose project state. Follow the dependency and release gates in `docs/migration/migration-roadmap.md`. Work in this repository. Preserve the source checkout and its production service.

After reading the checkpoint, use the [continuation guide](docs/migration/continue.md) to locate the active task, its acceptance criteria and verification commands.

Rate limits can interrupt a session without warning, and Rider can crash at any time. Keep `docs/migration/progress.md` current throughout the task. Record the revision, changes, last successful validation, failures, decisions, running jobs and their log locations, and the next concrete command. Update it when starting long-running work and when each result arrives. When the conversation context grows large, update the checkpoint and compact the conversation. On resumption, read the checkpoint and inspect Git, running jobs, and their logs before repeating work. Keep credentials and private note contents out of checkpoints.

This is the standalone Tauri 2 and static web repository. The Git and reader conventions below apply here. The legacy ASP.NET, Redis, Compose, GtdSystem and Cloudflared service belongs to the source repository. Didaske screenshot checks run against a fresh local Didaske build. Preserve historical baselines separately. Publishing Pages, signed packages, data releases and switching the domain require the respective migration gates.

Read `docs/migration/literature-expansion.md` as an owner-approved requirement before making corpus, catalog, search, route, packaging or public-site architecture decisions. Didaske must support a growing library of Bible translations and literary authors and works; do not assume the initial corpus is final. Preserve migration gates and existing source content.

# Agent Guidelines

- Publish all repository changes through a pull request and give the owner its direct URL. Preserve unrelated staged and unstaged work.
- A task is complete only after its authorized merge, all applicable post-merge checks, deployment and real functionality checks succeed. When a related failure is discovered, continue diagnosing and fixing it without waiting for another owner instruction, within the authorized scope. Record and report genuine blockers requiring owner input; never describe an unverified deployment as complete. Preserve all merge, publication and safety gates.
- Embed every changed screenshot directly in the pull request description. Put the new capture beside the previous capture from the PR base when available, and identify the view, language and viewport. Include new and removed captures and label any unavailable side. Use GitHub attachments or image URLs pinned to the reviewed commits so the description renders the images without opening an artifact or leaving the PR. State when there are no visual changes.
- Do not treat sudden changes in staged files or commits as an agent error. The user may stage or commit files while a session is still in progress.
- Keep repository content in English, even when the conversation is in Polish.


## Didaske reader conventions

- Use **Didaske** as the product name in both languages. The planned public origin is `https://didaske.com/`. Resolve public links through the shared application configuration.
- Use modal-first navigation for contextual reading details, including footnotes, word grammar, dictionary entries and verse comparisons. A click or keyboard activation opens the detail over the passage. Every detail modal must have a visible, localized **Open full page** link to a dedicated, directly addressable view showing the same information. On Pages, TNP notes and Greek word analyses use fragments on the verse comparison, and literary notes use fragments on the division. Use that URL as the trigger's real link so direct visits, opening in a new tab and reading public details without JavaScript work.
- Let the reader dock the open detail on the **left, right, top or bottom**, move it to another edge, undock it or close it. Keep the chosen detail visible while the reader scrolls or opens another passage in the same tab. Docking releases the modal focus trap and makes both the reading area and the panel keyboard accessible. Preserve the reader's place and keep other tabs independent.
- Preserve TNP editorial markup from the source EPUB. Link each printed footnote marker to the corresponding note, including repeated markers that refer to the same explanation and render the words of Jesus in bold over exactly the marked spans. Check the text, note associations and bold boundaries in both UI languages.

# Codex instructions

## Required screenshot checks before merge

- Codex must run the screenshot tests itself in its current execution environment,
  including Codex Cloud/Web, before reporting changes as ready for merge. A GitHub
  Actions workflow is optional and does not replace this check.
- Run commands from the repository root. If dependencies are missing or have
  changed, prepare them with `bash scripts/setup-visual-tests.sh --with-deps`
  while network access is available. Omit `--with-deps` only when Chromium's
  system dependencies are already installed.
- After the final edits, run
  `env -u KDJ_VISUAL_BASE_URL bash scripts/test-screenshots.sh`.
  This must test the current checkout, not production or a previously started
  application. The runner rebuilds the local SQLite snapshots and frontend, starts
  an isolated HTTP server, verifies the tag route, and cleans up afterward.
  Do not start containers or export a Redis dump for this check.
- Treat failed comparisons, missing baselines, and setup failures as blockers to
  declaring the changes ready for merge. Fix the cause and rerun the tests; if
  execution is blocked by the environment, report the exact blocker and mark
  validation incomplete. Never substitute a previous run or assume CI will run it.
- Do not update baselines just to make tests pass. For intentional UI changes,
  inspect the affected screenshots, explicitly update the relevant baselines,
  and then rerun the normal comparison without `--update-snapshots`.
- In the handoff, report the command and result, and point to
  `screenshots/results/` and `screenshots/report/` when a comparison fails.
  Passing tests do not authorize merging, deployment, staging, or commits.

## Git and pull request workflow

These rules apply to laptop and hosted checkouts.

1. Fetch the latest remote state before making changes. Start a `codex/<short-description>` branch from the current remote default branch.
2. Preserve local and remote history and unrelated staged and unstaged work. Use an isolated worktree if needed to leave the user's working branch intact.
3. Run the relevant build, automated tests and required screenshot comparison after the final edits. Commit only the task changes after required validation passes.
4. Check the remote default branch again before publishing. Integrate incoming changes without rewriting shared history and rerun affected checks.
5. Push the task branch and open a pull request targeting the default branch. Record the change, validation and any limitations in the description.
6. Verify that the pull request is open and targets the correct repository and branch. Give the owner its direct URL and the validation results.
7. Leave merge and release to the owner. Follow the Didaske migration gates for deployment and preserve the legacy service.

## Safety

* Never force-push to `master` or `main`.
* Never rewrite shared branch history.
* Never expose credentials, tokens, secrets, environment variables containing secrets, or authentication files.
* Do not modify CI/CD workflows unless the task explicitly requires it.
* Do not merge pull requests or deploy changes unless explicitly instructed.
