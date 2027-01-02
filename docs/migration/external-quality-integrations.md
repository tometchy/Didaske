# Additional GitHub quality and security integrations

Owner request (29 December 2026): keep every current check and automation, add all of the useful free integrations previously proposed, and permit overlapping feedback. This is an additive rollout, not a migration or a replacement for Dependabot, OSV, the reader/corpus, native, Pages, mobile, musl, signing, Lighthouse, visual evidence or the trusted merge reconciler. The source code is GPL-3.0-only; the separate content licences and redistribution restrictions still apply.

## Additional free AI reviewers (31 December 2026)

Continue with [the expanded hosted AI review installation guide](free-ai-code-review.md) for Mergestorm Vortex and fourteen other offers, including plan eligibility, source links, per-app setup, permissions and compatibility checks. Keep every integration below; no provider replaces another.

## Installation status and rollout

**Prepared is not installed.** The repository contains initial configuration, a separate diagnostic workflow and this owner runbook. Installation and account-side settings cannot be inferred from committed files. At the preparation date the GitHub App installation interface required sign-in; no third-party access was granted and no paid plan/trial was activated. The owner should verify the actual services at [GitHub Settings → Applications → Installed GitHub Apps](https://github.com/settings/installations) and in each vendor dashboard. The GitHub connector cannot enumerate arbitrary third-party app installations.

Activate in the numbered order below, one service at a time; it is fine for several services to report the same problem. Do not remove any existing tool. Stop if a vendor offers only a paid tier or asks for a payment method, broad access, or access to private repositories, and notify the owner. Free plans and quotas were researched on 29 December 2026 and can change. Didaske is a public personal-account repository, not a GitHub organization; if a vendor cannot onboard that account to its free plan, record that limitation instead of transferring ownership or subscribing.

### Common GitHub App installation (repeat for each app)

1. Open the marketplace or App link in the numbered section. Select **Add / Install / Open Source / Free ($0)**, not an expiring trial or paid option. If the page says “Set up a free trial”, find its Open Source plan or the vendor's explicit OSS signup before continuing.
2. Sign in to the service using the GitHub account **tometchy**, review the vendor and its terms, choose the installation account **tometchy** and **Only select repositories → Didaske**. Do not select All repositories, Notes, other private content, signing credentials or any other repo. Do not supply a personal access token unless a section explicitly describes a narrowly scoped service upload credential, not an account PAT.
3. Review the listed permissions before approving. Never grant branch-protection or ruleset bypass, administration write, deployment/release access or unrestricted secret access. Some review apps request repo/PR write access to post feedback; do not enable direct default-branch commits, auto-approval, auto-merge, auto-rebase or automatic repair unless the specific scoped feature here calls for it. Scope OAuth account access as narrowly as possible too. If the offered permissions cannot meet this policy, do not install; report the gap.
4. In the vendor dashboard import **tometchy/Didaske**, make the project public/open-source if a visibility option exists, and select **master** as the default branch. Configure comments/read-only reports first. Explicitly turn off automatic billing, paid AI credits/top-ups, and auto-remediation where it would duplicate existing automation.
5. For a dashboard-based scan start its initial scan; for the workflow-based uploads configure the named variables/secrets below only after the app is installed and the free tier confirmed. Repository variables go under [Settings → Secrets and variables → Actions → Variables](https://github.com/tometchy/Didaske/settings/variables/actions); secrets under [Actions → Secrets](https://github.com/tometchy/Didaske/settings/secrets/actions). Use only repository-specific service credentials. Never paste secrets into a PR, work log, bot comment or terminal command argument. Do not change the existing production, signing or merge environments/secrets.
6. Verify on a normal same-repository **manual-only** probe PR (branch such as quality-probe/service-name, not codex/, chatgpt/ or dependabot/; no `/automerge` opt-in; leave Draft until the owner decides). Make a small genuine source or test improvement, never deliberately introduce a real secret or malicious dependency. Check the check name, latest head SHA, visible findings, service dashboard, limits, and that original product and OSV checks still behave identically. Do not merge an artificial probe. Record installed/verified/blocked status and link the probe/run in its own work log.
7. Only then activate the next app. An absent, skipped, neutral or pending scan is not evidence that the code is clean. The trusted reconciler requires every current-head check run to succeed except completed `neutral` non-required reports and an explicitly allowlisted report-only check with a completed `skipped` conclusion. The current exception is the exact `CodeRabbit` check from verified GitHub App ID `347564`, only while its context is not required by master branch protection. Never treat a skipped report as a successful review. Neutral/skipped reports (for drafts, size/rate limits or partial scans) still require investigation; request a supported retry or configure the new vendor for comments/dashboard reporting where possible. If there is no safe compatible setting, pause its GitHub check publication or leave its external integration pending owner decision, retaining the scan/report where supported. Do not waive required checks, exempt unknown skipped checks, dismiss findings indiscriminately, or fake success. No app is authorized to merge PRs, modify branch protections, update owner agent branches automatically, or publish releases.

### Configure the optional report workflow

[Additional quality reports](../../.github/workflows/external-quality-reports.yml) is separate from the existing verification and runs on PRs into master, master pushes, and manual dispatch. It checks out the PR head for attribution; the existing authoritative product/security workflows verify the integrated merge result. It runs the existing JavaScript reader unit tests with Node 24 spec, LCOV and JUnit reporters (and prepares the existing corpus/literature prerequisites). It publishes the build/quality-reports artifact, with repo-root source paths; this is **JavaScript reader unit-test coverage only**, not a measurement of all Didaske source or browser/native coverage. Unloaded files and untested platforms remain a coverage gap. No existing test suite or workflow is removed, and test failures remain failures. The mandatory reader verification independently requires at least 60% line coverage for the same loaded JavaScript source scope, via `npm --prefix app test`. The separate upload remains diagnostic so a below-floor report can still be published.

The service uploads are individual **steps**, off until the corresponding DIDASKE_*_ENABLED repository variable equals the literal true. Forks, Dependabot and non-owner PRs still generate the local artifact but are not given service secrets. Optional uploads run on owner-account same-repo PR heads or master. No write-capable production credential is used. Service errors should be investigated, not hidden. If an extra integration becomes unavailable or exceeds its free quota, the owner can disable its new upload variable, with the original checks and coverage artifact remaining. Do not treat a disabled/upload-skipped service as passing review.

Owner can use GitHub CLI after installing the app in the browser:

~~~sh
gh auth status
gh variable set DIDASKE_CODECOV_ENABLED --repo tometchy/Didaske --body true
# Use gh secret set CODECOV_TOKEN --repo tometchy/Didaske interactively,
# entering the actual token at the secure prompt; never put it in this command.
gh workflow run external-quality-reports.yml --repo tometchy/Didaske --ref master
gh run list --repo tometchy/Didaske --workflow external-quality-reports.yml --limit 5
# Set only the new affected variable to false to stop an optional uploader:
gh variable set DIDASKE_CODECOV_ENABLED --repo tometchy/Didaske --body false
~~~

Wait for this configuration PR to merge before dispatching on master. After a successful baseline report, open a real owner-account PR and verify both PR feedback and service dashboard for that exact head. Use the other variable names in the sections below. The local equivalent (run from a clean checkout, with Node 24 and Python 3.12) is:

~~~sh
npm --prefix app ci
python3 data/build/snapshot.py
npm --prefix app run pretest
mkdir -p build/quality-reports
(cd app && node --test --experimental-test-coverage --test-coverage-include='src/**' \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=lcov --test-reporter-destination=../build/quality-reports/javascript.info \
  --test-reporter=junit --test-reporter-destination=../build/quality-reports/reader-junit.xml \
  ../tests/reader/*.test.mjs)
sed -i 's|^SF:src/|SF:app/src/|' build/quality-reports/javascript.info
~~~

To expand later: add coverage.py for Python unittest discovery (pin the tool and export XML), cargo-llvm-cov for Rust native tests (reuse the existing native CI's Ubuntu/Tauri system libraries and preparations, pin the tool, run the exact locked unit-test feature profiles, export LCOV), and separately instrument browser/Playwright tests. Keep distinct flags/paths, use the same reports in both coverage services, and verify mapping, not just percentages. Do not send corpus exports or actual private Notes data.

## Applications — step-by-step service settings

All steps below follow the common GitHub installation procedure above. Each service link is its actual GitHub Marketplace/App entry, not an unrelated third-party action.

### 1. CodeRabbit — second AI reviewer

- [Marketplace](https://github.com/marketplace/coderabbitai) · [OSS plan/limits](https://kb.coderabbit.ai/articles/8856795235-how-do-i-activate-coderabbit-pro-for-my-open-source-project) · [commands](https://docs.coderabbit.ai/guides/commands) · [configuration](https://docs.coderabbit.ai/configuration/quickstart).
- Install and select its Open Source plan; activate Didaske in the dashboard. The committed [.coderabbit.yaml](../../.coderabbit.yaml) enables assertive review and draft reviews, excludes bulky raw third-party data/generated files, and does not request changes as a merge workflow. Verify the config is accepted, enable inline feedback and incremental reviews, disable auto-approval, auto-fix/commit and summary rewriting if it interferes with CI-owned PR visual evidence; opt out of code retention when available.
- On public repos below 10 stars the provider documents manual review triggers; OSS usage is rate-limited and Team-level, not unlimited. Manually request a full review from the PR itself using @coderabbitai review (see agent trigger guide). Check the status comment and review threads. Existing PRs may require this command even after setup. Never repeatedly spam it if rate limited.

### 2. SonarQube Cloud — static analysis

- [GitHub App (EU)](https://github.com/apps/sonarqubecloud) · [OSS plan signup](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/signing-up-for-plan) · [GitHub onboarding](https://docs.sonarsource.com/sonarqube-cloud/getting-started/github).
- Sign in to SonarQube Cloud using GitHub, import tometchy, select **Get SonarQube for OSS**, add Didaske as a public project and copy the displayed organization key and project key. If OSS is unavailable for the personal account use an actual Free public-project plan only if it includes the desired PR analysis; otherwise record the gap. Do not buy an Advanced Security add-on.
- Select **CI-based analysis**, disable Automatic Analysis (do not run both), generate a project-scoped analysis token. Add SONAR_TOKEN secret, SONAR_ORGANIZATION and SONAR_PROJECT_KEY variables, then DIDASKE_SONAR_ENABLED=true. The committed [sonar-project.properties](../../sonar-project.properties) scopes sources, tests, and LCOV. Initial Rust metrics are supported but Clippy execution is deliberately not yet enabled in this lightweight job; enable full Clippy using the native prerequisites/manifest in a follow-up. Don't represent a metrics-only Rust report as full static linting. 
- Run the separate reports workflow on master, then a PR. Verify analysis, issues, and quality gate (new code focus, not a blanket acceptance of historic findings). Use the same workflow or dashboard for reanalysis.

### 3. Socket Security — dependency and supply-chain risk

- [Marketplace](https://github.com/marketplace/socket-security) · [free/OSS FAQ](https://docs.socket.dev/docs/faq) · [GitHub setup](https://docs.socket.dev/docs/socket-for-github) · [PR scans](https://docs.socket.dev/docs/socket-for-github-pull-request-scanning).
- Install on Didaske, choose Free. Public OSI-licensed projects may request a Business-plan OSS grant; do so only if no cost/auto-renewal. Enable PR alerts and project reports for npm and Cargo; confirm both lockfiles appear. [socket.yml](../../socket.yml) uses the required schema `version: 2` and turns on alerts without excluding manifests. In security policy keep confirmed malicious packages as meaningful Block findings, report suspicious additions as Warn, and triage all alert types. Do not suppress real risks to achieve green checks.
- Do not turn on competing automated remediation PRs. Verify both manifest/lockfile detection and PR feedback. New opens/reopens/pushes automatically scan; use supported dashboard scan or re-push a genuine fix if necessary. No verified generic comment command to trigger Socket is documented here.

### 4. Codecov — test coverage

- [Marketplace](https://github.com/marketplace/codecov) · [free for open source](https://about.codecov.io/for/open-source/) · [token setup](https://docs.codecov.com/docs/adding-the-codecov-token).
- Sign in with GitHub, install the app and add Didaske; select Open Source. Obtain a repository upload token and store it as CODECOV_TOKEN (not a GitHub PAT). Set DIDASKE_CODECOV_ENABLED=true.
- Run the reports workflow on master first and then an owner PR. Check that the JavaScript flag maps to app/src and that coverage is shown on the correct SHA. [codecov.yml](../../codecov.yml) sets the JavaScript project line-coverage target to 60% with zero tolerance and non-informational status; patch status remains informational. The initial Node 24 report on master recorded 66.06% line coverage ([run 53189494652](https://github.com/tometchy/Didaske/actions/runs/53189494652)). The existing required `PR verification complete` gate also enforces the 60% floor through `npm --prefix app test`, even for Dependabot, fork PRs, and disabled/unavailable uploads. Do not require the external status as a separate branch-protection context while uploads are intentionally limited to owner PRs and master. Coverage measurements may differ between Node and Codecov; investigate discrepancies. Keep native coverage separate, not assumed.
- To reupload, rerun the reports job; it regenerates the report before uploading.

### 5. GitGuardian — exposed credentials

- [Marketplace](https://github.com/marketplace/gitguardian) · [App](https://github.com/apps/gitguardian).
- Install Free monitoring on public repositories, select Didaske, enable incidents for new commits/PRs and scan repository history if included by the free plan. Use privately delivered alerts and the dashboard; don't post credential values in public issues. Confirm existing GitHub secret scanning and push protection remain enabled.
- Start a supported historical/on-demand scan in the dashboard if available; continuous monitoring reacts to commits. No invented bot trigger. If a credential is found, the owner revokes/rotates it at the provider first, then coordinates remediation. Do not insert test secrets in a public commit.

### 6. StepSecurity — GitHub Actions runtime security

- [Marketplace](https://github.com/marketplace/harden-runner-app) · [Community plan](https://www.stepsecurity.io/pricing) · [Harden Runner](https://github.com/step-security/harden-runner).
- Install Community for the public repo on GitHub-hosted runners; set DIDASKE_STEPSECURITY_ENABLED=true. The pinned initial audit-mode step in the separate quality workflow runs before checkout. Confirm logs/dashboard show expected network activity and investigate deviations. Do not add a blanket permission write grant for automatic workflow remediation.
- Once observed and reviewed, extend the pinned audit step to the existing non-privileged CI jobs in a separate PR (Linux/Windows/macOS features vary). Do not insert an unreviewed agent into production-signing or merge-credential jobs. If proposing egress blocking, baseline actual destinations first and test each platform; don't turn off downloads needed by existing gates. Free Community does not cover self-hosted runners.
- Trigger via the reports workflow or normal CI run where the action has been added.

### 7. Sourcery — additional AI reviewer

- [Marketplace](https://github.com/marketplace/sourcery-ai) · [open-source plan](https://github.com/sourcery-ai/sourcery) · [GitHub quickstart](https://docs.sourcery.ai/start/quickstart-github/) · [review settings](https://docs.sourcery.ai/reviews/configure/).
- Sign in, connect Didaske, confirm public-repo free reviews. In repository review settings enable AI review comments, review guide and a Balanced or Verbose profile. Enable draft reviews if offered, and disable auto-approval, auto-commit and summary changes if they interfere with visual evidence. Review settings must not grant merge authority. No paid security add-on.
- New PRs/new commits receive review; manual command @sourcery-ai review asks for a fresh review, including when a draft was already reviewed or after incremental-review cap (documented five automatic re-reviews). See [review behavior](https://docs.sourcery.ai/reviews/anatomy-of-a-review/). Inspect actual comments/check on the latest head. Optional authenticated [Sourcery MCP](https://docs.sourcery.ai/api/mcp-server/) for a local coding client is not needed to use gh comments; avoid expanding its permissions without owner authorization.

### 8. autofix.ci — scoped formatting fixes

- [Marketplace](https://github.com/marketplace/autofix-ci) · [App and usage](https://github.com/apps/autofix-ci). Select Open Source $0.
- Install on Didaske. It requires a workflow which executes a **predefined** safe formatter then calls the app. Do not run generic AI-generated shell commands, apply arbitrary bot suggestions, auto-commit baselines/corpus/lockfiles or rewrite default-branch history.
- Example for an owner-approved isolated formatting probe, in a new branch workflow using the existing native Rust setup. The owner/agent must evaluate the generated patch before enabling recurring auto-fixes. Keep the formatter and app in a dedicated non-privileged PR workflow, with no release keys, no write token and no pull_request_target. Use current verified action SHA; the v1 SHA was resolved during preparation.

~~~yaml
- name: Format Rust only (verify the resulting diff)
  run: cargo fmt --manifest-path app/src-tauri/Cargo.toml --all
- name: Submit formatter patch to autofix.ci
  uses: autofix-ci/action@c5b2d67aa2274e7b5a18224e8171550871fc7e4a # v1
~~~

- Do not activate automatic commits until a real formatter diff has been reviewed and the vendor's supported branch/PR filtering and permissions are verified. No auto-fix to trusted Dependabot branches. Run the dedicated workflow on a same-repo owner PR/open or new commit; check the new SHA and fresh original CI. If no approved formatter exists, leave the app installed but inactive, and prepare a focused follow-up PR for the formatter policy. The committed reports workflow deliberately never changes files or commits fixes.

### 9. Codacy — static code quality and AppSec

- [Marketplace](https://github.com/marketplace/codacy) · [pricing](https://www.codacy.com/pricing) · [GitHub integration](https://docs.codacy.com/repositories-configure/integrations/github-integration/).
- Import Didaske, choose Open Source; enable source analysis, duplication, complexity and security checks available on the free plan. Restrict source exclusions to generated outputs, imported texts and binary assets (not application source, manifest or workflows).
- In repository Settings → Integrations enable GitHub PR comments, review issue categories; initially use a report-focused new-code policy rather than an uncalibrated global quality threshold. Check which languages are supported; don't assume native Rust coverage if it is not shown. No paid AI scans or automated merges.
- New PRs/commits trigger scan; older PRs use Pull Requests → selected PR → Reanalyze. [Reanalysis guide](https://docs.codacy.com/faq/repositories/how-do-i-reanalyze-my-repository/). Codacy Cloud CLI, if installed and authenticated separately, can use codacy pull-request PR_NUMBER --reanalyze-and-wait in a Didaske checkout; see [command reference](https://github.com/codacy/codacy-skills/blob/master/skills/codacy-code-review/SKILL.md). No generic GitHub comment command assumed.

### 10. Semgrep — independent source security

- [GitHub App](https://github.com/apps/semgrep-app) · [licensing](https://docs.semgrep.dev/usage-and-billing/overview).
- Sign in to Semgrep, connect Didaske only, choose free Code/Supply Chain access if eligible (free licence for <=10 monthly contributors per provider terms, check actual account limits). Enable cloud-managed PR/default-branch scan if the dashboard offers it; otherwise follow the vendor's setup for Semgrep CI using a pinned official action/image and project-scoped token. Keep the repository's existing OSV checks. 
- Enable relevant JavaScript/Python/Rust rules actually supported, verify findings are visible and do not assume paid cross-file analysis/Secrets functionality. Initial results should supplement, not erase, other tools; no auto-fix or billing.
- Scan new PR/commits or run the connected Semgrep scan workflow/dashboard; no verified PR comment trigger. For local free Community Edition use the official installation and semgrep scan --config auto, with due review of fetched registry rules, or use checked-in reviewed rules. Do not upload sensitive inputs.

### 11. CodeFactor — independent maintainability check

- [Marketplace](https://github.com/marketplace/codefactor) · select Community (unlimited public repositories).
- Sign in, add Didaske, select master and enable PR analysis when available. Scope analysis to applicable supported source languages; review repository settings and exclusions so raw data/generated artifacts are not treated as source. Inspect code quality grade and PR annotations; don't impose an uncalibrated global grade requirement.
- Push/new PR triggers analysis; initial/reanalysis via dashboard. No verified manual comment command.

### 12. Snyk — supplemental vulnerability scan

- [Marketplace](https://github.com/marketplace/snyk) · choose Free, not a paid trial.
- Sign in to Snyk, under GitHub integration import Didaske only; enable the applicable Open Source dependency projects and Snyk Code if available within actual free limits. Verify npm lockfile import and whether Cargo/Rust is supported by the selected product; unsupported ecosystems remain explicitly covered by OSV/Socket. Do not grant unrelated project or cloud credentials, enable duplicate remediation PRs or upgrades, or pay for expanded test quotas.
- Enable PR testing and periodic monitoring if free quota permits; test from the dashboard or normal PR events. If coverage is limited, note quota and what is scanned. No generic bot trigger is assumed.

### 13. Mend Renovate — complementary dependency updates

- [Marketplace](https://github.com/marketplace/renovate) · [configuration](https://docs.renovatebot.com/configuration-options/) · [regex manager](https://docs.renovatebot.com/modules/manager/regex/).
- Install Renovate Community Cloud ($0). Let the first scan read the committed [renovate.json](../../renovate.json). It enables selected managers *outside* Dependabot's npm, Cargo and GitHub Actions managers, including a narrowly scoped custom regex for Alpine's inline container version in postmarketOS CI. The dependency dashboard must be approved before generating updates; limit concurrency to one PR, no automerge, no duplicate vulnerability alerts. Confirm the dashboard actually finds the Alpine pin and any other applicable files; managers with no manifest are harmless.
- Reject any onboarding config that enables overlapping managers or automatic merging. A human must approve updates in the Dependency Dashboard and explicitly review/merge each bot PR under existing checks (no special trusted auto-merge eligibility). Run a new scan through Mend's dashboard if offered; approve a specific update by checking its dashboard checkbox. Do not use blanket approval or auto-merge commands. Keep Dependabot unchanged.

### 14. Mergify — test metrics only, not a merge controller

- [Marketplace](https://github.com/marketplace/mergify) · [pricing](https://mergify.com/pricing) · [Test Engine setup](https://docs.mergify.com/test-engine/setup/github-actions/) · [JUnit](https://docs.mergify.com/test-engine/test-frameworks/junit/).
- Sign in and select Open Source, install on Didaske only. Do not enable Merge Queue, rules, auto-rebase, scheduled merge, auto-retries, branch protection management, quarantine, approval, or scope-based skipping. No Mergify merge rule is committed. CI Insights was deprecated on 16 Dec 2026 ([sunset notice](https://docs.mergify.com/changelog/2026-12-16-ci-insights-is-sunset/)); do not install it for new projects.
- Enable **Test Engine** in Repositories dashboard if the free plan and personal-account support allow it. Generate a narrowly scoped CI Reporting application key (not a GitHub PAT, no write/merge capability) and store MERGIFY_TOKEN; set DIDASKE_MERGIFY_ENABLED=true. Test Engine receives the JUnit output of the separate report job; the actual test step outcome is retained, no failure can become success. Verify Report accepted and dashboard counts on master then PR. If Test Engine cannot be activated at $0, record blocked and leave it off instead of enabling merge automation.
- Trigger with the report workflow on master or owner PR. The trusted Didaske reconciler remains the only automated merge authority.

### 15. DeepSource — extra deterministic review

- [Marketplace](https://github.com/marketplace/deepsource-io) · [billing](https://docs.deepsource.com/docs/platform/reference/billing) · [analyzers](https://docs.deepsource.com/docs/platform/reference/core-analyzers).
- Choose its Individual/Open Source free static-analysis plan; no credit card, AI Review metered credits, paid dependency targets or auto-billing. Activate Didaske, confirm [.deepsource.toml](../../.deepsource.toml) settings (JS, Python, Rust and shell) are accepted from master in Settings → Code Review. Enable secrets/other analyzers if included and no extra cost; disable automatic fixes/formatting commits.
- Allow overlapping feedback from the analyzers, inspect PR findings and dashboard grade. Open/push triggers analysis; use dashboard rescan/rerun if available. Free OSS plan has static analysis/formatter rate limits (1,000 per month each according to provider; personal-account limits may differ). No unverified PR comment command.

### 16. Coveralls — independent test coverage

- [Marketplace](https://github.com/marketplace/coveralls) · [free open-source registration](https://coveralls.io/sign-up) · [GitHub Action](https://github.com/coverallsapp/github-action).
- Sign in with GitHub, choose $0 Open Source, enable Didaske; set DIDASKE_COVERALLS_ENABLED=true. The separate report workflow sends the same JavaScript LCOV as Codecov using its read-only GitHub token. Do not widen GitHub token permissions if the vendor requires write; review a safe alternative first.
- Run on master then owner PR; verify coverage paths, report attribution and visible PR feedback. It is intentionally an independent interpretation of the same coverage data, not a second independent test run. Keep initial coverage thresholds informational/reporting-focused and extend both coverage tools together.
- Rerun the report job to regenerate and upload coverage.

## Free native GitHub additions (not extra GitHub Apps)

### 17. GitHub CodeQL and native secret scanning

- [Code scanning](https://docs.github.com/en/code-security/concepts/code-scanning/setup-types) · [Security settings](https://github.com/tometchy/Didaske/settings/security_analysis).
- In Settings → Security and quality/Advanced Security, retain existing Dependency graph, Dependabot alerts/updates and OSV SARIF reporting. Verify Code scanning setup; if CodeQL is not already configured, enable Default setup for supported languages for the public repo (or a reviewed advanced setup if the native build requires it). Verify which languages are actually scanned, including JavaScript/Python/Rust where supported. Do not replace OSV or upload the same SARIF as another tool identity. Turn on native secret scanning and push protection if available at no cost and not already enabled. Review security alerts privately as required.
- Default setup runs on eligible PRs/pushes/schedule; use GitHub's CodeQL workflow run UI/API if available. Existing security page is the source of results.

### 18. OpenSSF Scorecard — repository supply-chain posture

- [OpenSSF Scorecard Action](https://github.com/ossf/scorecard-action) (free open source action, not an app). Use version at least v2.4.4 after the 2026 infrastructure change; [notice](https://github.com/ossf/scorecard/issues/5208).
- For a follow-up repository PR, use upstream's current recommended scheduled/default-branch-only workflow with a SHA-pinned scorecard action (v2.4.4 resolved to 2d1146689b8cda280b9bc96326124645441f03bc during preparation), read-only contents plus narrowly scoped security-events:write to publish SARIF if chosen. No write-capable release token, no arbitrary code from a PR executed with security permissions, no automated policy changes. Verify scorecard output and findings without conflating them with known-vulnerability scans. Do not install the retired hosted Allstar app.
- A local agent may inspect a score using the documented Scorecard CLI or dispatch the reviewed workflow once it exists; don't assume it is active merely because this instruction exists.

## Follow-up and monitoring

Use [review triggers and agent playbook](external-quality-review-triggers.md) on every task. Confirm each activation with real checks, and record provider/plan, settings, last scan/run URL and limitations. Missing plan eligibility, account permission, network access, service token, or real end-to-end activation is an explicit verification gap, not evidence of success. Keep all existing required controls in place.
