# Dependency and security maintenance

## Automated coverage

- [Dependabot configuration](../../.github/dependabot.yml): npm in `app/`, Cargo in `app/src-tauri/` and GitHub Actions (including reusable workflows) are checked each weekday. Patch/minor version updates are grouped per ecosystem; major upgrades are separate and require review. Cargo also allows indirect version updates. Normal npm version updates cover direct dependencies and may refresh transitives during lockfile resolution; security scanning covers the locked transitive tree. No auto-merge.
- [Scheduled dependency security scan](../../.github/workflows/dependency-security.yml): OSV-Scanner checks both committed lockfiles (production, development, direct and transitive dependencies) every day at 03:37 UTC, on relevant master pushes and on manual dispatch. The scan reports known advisories to Security > Code scanning on master and fails on vulnerabilities or scan errors. A separate default-branch-only job with issues:write maintains one bot-owned tracking issue when the scan fails; it links the current run, distinguishes investigation from confirmed findings and closes only on a successful scan. It never executes PR code or scan artifacts. No secrets or undisclosed exploit details are posted.
- [Dependency security review](../../.github/workflows/dependency-security-pr.yml): compares the PR merge result with the base for newly introduced vulnerable locked packages. A failed scan is not a pass. Review the separate security check together with the existing seven-group PR verification. No change to release workflows or publication permissions.

## Repository activation and monitoring

Dependabot version updates start after the configuration lands on master. In [Settings > Advanced Security](https://github.com/tometchy/Didaske/settings/security_analysis), confirm the dependency graph, Dependabot alerts and Dependabot security updates are enabled. Security updates can open remediation PRs outside the version-update schedule; an alert without an available safe upgrade still needs triage. The version configuration alone does not turn these settings on. Confirm the first Dependabot runs and the first default-branch OSV scan (including SARIF and the tracking job); investigate disabled/failed jobs rather than assume coverage. Existing code scanning and secret scanning alerts, if enabled, are additional inputs, not replacements for OSV.

On every task, inspect [PRs](https://github.com/tometchy/Didaske/pulls), [issues](https://github.com/tometchy/Didaske/issues), [Dependabot alerts](https://github.com/tometchy/Didaske/security/dependabot), [code scanning](https://github.com/tometchy/Didaske/security/code-scanning), [secret scanning](https://github.com/tometchy/Didaske/security/secret-scanning) and recent security workflow/Dependabot update runs. If a security tab or API is not accessible, record the gap and ask for an authorized check; do not conclude there are no alerts. Prioritize unresolved security exceptions over unrelated work, highest risk first, and coordinate overlapping work. Do not duplicate an effective automated remediation or blindly merge, silence findings or alter baselines/gates.

## Exception-only agent work queue

| Automation state | Agent action |
| --- | --- |
| Bot PR is green, conflict-free and awaiting owner review/merge | No task; leave it to the owner. |
| Bot PR or update job is running/pending | No task; allow automation to complete. |
| Temporary CI or registry error | Let normal retries/rebase/recreate recover; investigate only persistent failures. |
| Persistent conflict, unsatisfiable dependency resolution, compile/test/visual/performance/security failure attributable to the bump, or failed updater unable to recover | Diagnose and repair the existing update or a linked focused replacement. |
| Confirmed vulnerability with a working automated remediation PR | Do not duplicate it; monitor and flag urgent exposure if necessary. |
| Confirmed vulnerability without an effective automated fix, or persistent security scanning failure | Prioritize triage and remediation; record the blocker if no safe fix is available. |

Only the exception rows generate dependency tasks for new sessions. Routine upgrade availability (including major versions) does not. Do not add a recurring manual dependency-bump backlog. A bot PR's non-draft status alone is not proof of readiness; inspect current-head checks when classifying it. Preserve owner merge authority.

## Coverage limits

The lockfiles do not describe the complete platform supply chain. The following additional version pins and generated dependency sets are outside full automated coverage: Node/Python/Rust/Java toolchains and runner images, system packages installed by apt/apk/brew, Alpine container in postmarketOS workflow, Flatpak GNOME runtime/SDK and manifest, generated Android Gradle/iOS dependencies, browsers installed by Playwright, manually downloaded tools and the separately installed Lighthouse package in web-performance.yml. Dependabot does not manage all of these inline pins or generated manifests. Do not create recurring agent tasks solely to bump these pins. Investigate them when a concrete compatibility/security failure, unsupported platform, or relevant advisory is identified; extend automation where practical and keep this coverage inventory accurate as packaging changes. No Python third-party package manifest or committed Gradle/Podfile lockfile exists in the inspected tree. OSV checks published advisories for the specified lockfiles, not application source bugs, OS packages, zero-days or every build dependency. Never describe a clean scan as proof of absence of vulnerabilities.

## Validation

Keep every automated dependency PR subject to the same full product verification, including both Lighthouse profiles, visual comparison and the independent dependency review. For an exception requiring manual intervention, review changelogs, toolchain constraints, lockfile changes and major migrations; keep compatibility pins only with documented reasons. Do not disable checks to fix an update. A bot-created non-draft PR is not the agent's readiness signal: convert it to Draft when actively taking responsibility for an unfinished fix where permitted, and follow AGENTS.md before marking it Ready. The owner retains merge and release authority.
