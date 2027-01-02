# Free hosted AI pull-request reviewers

Owner follow-up, 31 December 2026. Extend [the external integrations rollout](external-quality-integrations.md) without replacing any existing service. Didaske is a public personal-account GPL-3.0-only code repository; the separate content licences remain unchanged. The following offers are documented as recurring free, public/open-source, or conditional OSS grants as of 31 December 2026. They are **candidates awaiting account-side activation and validation**, not installed services. CodeRabbit feedback is already visible on [PR #133](https://github.com/tometchy/Didaske/pull/133); this does not establish that other previously prepared apps are installed.

## Start here: every app

1. Inspect [installed GitHub Apps](https://github.com/settings/installations) before installing another copy. Use the vendor or Marketplace link below and sign in with GitHub as `tometchy`. Select a genuine Free/Open Source plan ($0), not a trial that converts to paid, a paid plan that starts with promotional credits, or metered overage. Never add a payment method or paid provider key.
2. On the GitHub installation screen, choose the personal account **tometchy**, **Only select repositories**, and **Didaske**. Review all permissions before authorizing. No private Notes, other repositories, org-wide access, production secrets, Actions write, branch-protection administration or bypass. Some services combine reviews with optional write-capable repair tools; leave those disabled, and if review-only operation without prohibited permissions cannot be established, do not install. Read their data terms and use only the authorized repository.
3. Return to the service dashboard, connect/import Didaske and enable automatic PR reviews (prefer ready/non-draft PRs, and full review on significant updates when allowance permits). Keep review comments/reporting enabled, disable auto-approve, auto-fix, merge, rebase, remediation PRs, pipeline/runners, and automated billing. No extra required status contexts or changes to branch protection. Never upload secrets or configure vendor agents to run tests or modify the code.
4. Activate **one service at a time**. Use a manual-only same-repository probe branch (not chatgpt/, codex/ or dependabot/; do not opt in with `/automerge`) and a small genuine improvement. Mark ready if needed for a review, and do not merge the probe. Check the actual comment, SHA, review completeness, check name/result, dashboard quota, and that unchanged product/security verification still works. Completed neutral reports are non-blocking when not required by branch protection, but review their actual findings and limits. If no compatible comments-only mode exists and an unrecognized skipped or failed check blocks reconciliation, leave that new app unactivated or pause its check publication; do not waive required or unknown skipped/failing checks.
5. Record the provider, free plan confirmed, installation status, permissions, last verified review/check URL and limits in the task's work log. Do not call a missing, limited, neutral or skipped review clean. See [the trigger guide](external-quality-review-triggers.md) for all commands. Many vendors use organization terminology: if a personal account is not eligible, stop; do not transfer the repo or buy anything.

## Install first — published recurring free offers

### 1. Mergestorm Vortex

[Free OSS offer](https://mergestorm.ai/open-source) · [Billing](https://mergestorm.ai/billing) · [Security](https://mergestorm.ai/security) · [Setup and triggers](https://mergestorm.ai/blog/free-ai-code-review-open-source-github).

- Sign in at [Mergestorm](https://mergestorm.ai/), select **Install Vortex**, then Didaske only. Keep the public Free allowance: 40 credits/month shared by the account (vendor estimates ~55 ordinary reviews; actual cost depends on diff). No card.
- Enable Vortex automatic PR review; keep draft review off unless necessary. Do **not** install Cyclone (patches) or Surge (branch/merge/CI orchestration). Vortex has read-only Contents and feedback permissions.
- Open a PR or use the dashboard on an existing PR. Account owner manual comment: `@mergestorm-vortex review`.

### 2. Greptile

[Marketplace Starter](https://github.com/marketplace/greptile-apps) · [Pricing/OSS](https://www.greptile.com/pricing) · [Quickstart](https://www.greptile.com/docs/quickstart).

- Use Marketplace **Add / Free Starter**, then connect the repo in the Greptile dashboard and enable Didaske. Starter is listed as 50 credits/month, one active developer, no overages; the vendor pricing page separately offers an OSS application and paid Pro/Core trials. Confirm Starter is still offered in the actual account; optionally apply for free qualified non-commercial OSS access. Do not purchase credit or select a trial instead.
- Enable automatic review and skip drafts, with standard rather than higher-cost review modes. Do not turn on agents that generate or commit code. Review consumes credits, so do not repeat it for an unchanged head. Comment `@greptileai review` (the quickstart documents tagging @greptileai or @greptile for a manual review).

### 3. cubic

[Plans](https://www.cubic.dev/pricing-plans) · [GitHub App setup](https://docs.cubic.dev/ai-review/introduction).

- Select **Starter Free** (20 PR reviews/month) or the no-cost public-repo offer subject to fair use. Follow signup to install the App and enable the selected repo; check the actual free plan in Billing, not the seven-day paid-plan trial.
- Keep automatic reviews on, auto-approval, auto-fix, coding agents and merging off. Use the documented comment `@cubic-dev-ai review this PR` for pre-existing PRs/missing reviews.

### 4. CodeAnt AI

[Free plan](https://codeant.ai/lp/free) · [GitHub onboarding](https://docs.codeant.ai/setup/github).

- Sign in at [CodeAnt dashboard](https://app.codeant.ai), connect GitHub, select Didaske, confirm the Free plan: up to ten developers and 50 AI reviews/month according to the current provider offer. The public repo can also receive extra included quality/security feedback.
- Enable code review only and any relevant included report-only scanners. Turn off automatic CVE fix PRs, code repairs, merge/approval and cloud account access; do not activate any billable add-on.
- Comment `@codeant-ai: review` to review an older PR or rerun.

### 5. CodePeel

[Free plan](https://www.codepeel.com/free) · [FAQ](https://www.codepeel.com/docs/faq) · [Review docs](https://www.codepeel.com/docs/features).

- Open [CodePeel](https://www.codepeel.com/), create an account on Starter/Free ($0), click Connect GitHub, choose Didaske. Confirm 30 review units/month shared across channels; a larger PR may cost multiple units. Avoid pay-as-you-go (even if it says $0 base), trial upgrades, and any paid auto-fix.
- Enable GitHub PR reviews; review a ready PR. No confirmed free GitHub comment command; use supported dashboard reanalysis if offered or documented manual VS Code/MCP review within the same quota (no new model key). Never invoke paid PR chat or automated fix PRs.

### 6. inspect-review (Ataraxy Labs)

[Marketplace](https://github.com/marketplace/inspect-review).

- Click **Install it for free**, select Didaske only; provider lists 50 public PR reviews/month. Small/new provider: review its privacy/permission details especially carefully and verify result before relying on it.
- It automatically reviews opened PRs and posts findings. Use `/inspect` on an existing PR. Keep findings advisory; apply suggestions only after independent verification.

### 7. Codara AI Code Review

[Marketplace](https://github.com/marketplace/codara-ai-code-review).

- Click **Install it for free**, select Basic ($0), Didaske only. Marketplace lists unlimited repos/reviews and bot-posted review summaries (not necessarily inline findings or a check). Confirm actual current service availability; the vendor's separate CLI is not needed.
- Open a PR and check the summary contains actual bugs/improvements, not only a description. No verified comment command; use normal PR events or documented vendor UI rerun if offered. Leave pending if the app no longer operates.

### 8. Kai

[OSS eligibility](https://kaicontext.com/open-source/) · [First review](https://docs.kaicontext.com/help/reviews/first-review.html).

- Choose **Add Kai to your repo** on its OSS page, sign in/authorize, select Didaske. A public, detected OSI-licensed, active non-fork repo qualifies when installed by a maintainer. Free reviews share a monthly provider capacity; no unlimited guarantee. If eligibility fails, use the OSS application only.
- Set automatic review for ready PRs or pushes within quota; drafts/bots/forks can be skipped. Disable fixes, landing/merge and other write automations; if the App requires unacceptable write permissions, defer activation.
- Comment `@kaicontext review` or use the Review button.

### 9. MergeHarbor

[Free OSS program](https://mergeharbor.com/programs/open-source) · [GitHub setup](https://mergeharbor.com/docs/github) · [OSS activation](https://mergeharbor.com/docs/open-source) · [Manual trigger](https://mergeharbor.com/changelog).

- Sign in; Integrations → Code hosts → GitHub → select Didaske. In **Billing → Plan → MergeHarbor for open source**, select Didaske. No monthly cap for selected public repos, subject to hourly fair-use and economy routing.
- The GitHub App asks Contents read/write for fix branches and merging; explicitly review these elevated permissions and proceed only if the owner accepts the scope and review-only operation is established. Disable fixes/coding tasks, approvals, merge and gate changes in the console; no new API key.
- Comment `@mergeharbor review` to request review on the stable head.

## Further candidates — free, with plan/permission/check caveats

### 10. Qodo

[OSS offer](https://www.qodo.ai/solutions/open-source/) · [Quickstart](https://docs.qodo.ai/get-started) · [Review command](https://docs.qodo.ai/code-review/use-qodo-in-prs/code-review).

- Open the OSS offer, follow setup at [Qodo](https://app.qodo.ai/signin), link GitHub, select Didaske only. The normal commercial pricing advertises only a 14-day trial; confirm the public project will stay on the free OSS entitlement after trial before installing/enabling; if the dashboard offers only trial, ask provider for OSS plan, do not upgrade.
- Enable PR review only, no commits, auto-approvals or merge. Manual command `/qodo-review` (or `@qodo review this PR`).

### 11. Korbit AI

[Pricing and free OSS offer](https://www.korbit.ai/pricing.html) · [GitHub App](https://github.com/apps/korbit-ai) · [FAQ](https://www.korbit.ai/faq.html).

- Contact/choose the open-source path for **Korbit Max free for OSS** before activating, because the default signup starts a time-limited trial. Verify continued $0 eligibility on the personal account. Install the App only on Didaske and enable reviews (not approvals/merge).
- Trigger normal PR automatic review or the vendor's manual Review UI if available. No verified exact GitHub comment command; do not invent one.

### 12. Gitar

[Open Source plans and application form](https://docs.gitar.ai/account-billing/plans) · [Commands](https://docs.gitar.ai/commands).

- Submit the OSS application using the form linked by the provider: repo https://github.com/tometchy/Didaske and owner contact details supplied by the owner. Requires public repository, OSI licence and individually approved non-commercial OSS access; await approval.
- Follow the approval instructions, sign in, connect just Didaske; disable auto-apply, CI fixes, approval and merge, and confirm review-only permissions. Do not request unblock commands. Manual comment `gitar review`. If approval is refused or not offered, leave off.

### 13. MergeJudge

[Setup](https://mergejudge.si/guide/getting-started) · [GitHub App guide](https://mergejudge.si/guide/github-app-ai-pull-request-review).

- Click the official **Install on GitHub**, select Didaske; free diff-based AI up to ten reviews per repo per UTC calendar month while shared free capacity lasts, then rules-only. No panel account or key necessary for the public repo.
- **Compatibility caution:** documented `mergejudge/lane` may publish neutral/failure for review/block. Didaske's reconciler accepts completed neutral optional reports but rejects failures. Verify actual findings and check behavior in a probe; prefer comments-only/no-check mode, or obtain owner approval for the additional blocking effect of failures. No bypass or exception is added here. Normal PR events; no verified free manual comment trigger.

### 14. PR Lens

[Service/OSS](https://prlens.dev/) · [GitHub App](https://github.com/apps/coldtea-pr-lens).

- Sign in from the official App, select Didaske. Provider advertises free OSS hosted reviews and architecture/flow diagrams; older docs primarily describe visual explanation. Verify the current hosted app actually posts actionable findings, otherwise classify it as a complementary PR explainer, not a bug/security scanner.
- New PR and updates trigger reports. No documented comment command found. No external API key or separate paid local model usage required for the hosted option.

### 15. Veridical.dev

[Pricing](https://veridical.dev/pricing) · [OSS grants](https://veridical.dev/open-source) · [Security and setup](https://veridical.dev/security) · [Product review checks](https://veridical.dev/product/code-review).

- Create a workspace via the site, select the recurring Free plan for public repos within daily limits (not the one-time agent credit); connect only Didaske from the workspace. Optional OSS grant is separate and subject to eligibility. Do not use paid agent credits.
- Disable Ship, automated fixes, approval and merge. **Compatibility caution:** advisory check is shown as neutral by the vendor. Verify the report and its findings on a probe; an optional completed neutral report is non-blocking but is not evidence of a successful review. Leave required checks unchanged. No confirmed free manual review command; do not send Ship or apply commands.

## Additional software / not activated

- [Mergwell (formerly Octopus Review) GitHub Action](https://github.com/octopusreview/action) documents five free reviews per public repo per day. Its GitHub App is an alternative, but the current app-side free entitlement is not verified. Prefer reviewing App permissions and confirming free quota first. Installing its Action is a separate supply-chain change: inspect code, pin immutable commit, restrict write permissions to PR comments and use same-repository PR events without executing untrusted code or exposing secrets. No new workflow or third-party runner is activated in this PR.
- [Kodus Community](https://kodus.io/pricing/), [PR-Agent](https://github.com/The-PR-Agent/pr-agent) and [Robin Review](https://www.robinreview.dev/) are free software/bring-your-own-model options, not guaranteed free hosted AI reviews. An existing strictly free local model may be considered later in AIStaff; do not add a billable API key. 
- Cursor Bugbot, GitHub Copilot paid review, hosted Qodo/Korbit commercial trials and other trial-only offers are not part of this rollout. Existing paid subscriptions are not a free unlimited API allowance.
- CodeRabbit, Sourcery and the original software-quality/security tools remain in place. Do not uninstall or replace any existing integration.

## Completion

After each activation, inspect the actual current PR review/check and remaining quota. Agents must consume **all available** feedback, including duplicate findings, and track missing services as unverified. If a credible finding appears, independently validate and fix it with tests; no review bot has owner authority. Do not force reruns by pushing empty commits or spend free quota on every transient edit.
