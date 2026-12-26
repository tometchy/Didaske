# Work logs

Each development PR has a separate Markdown work log using its ADR's exact UTC timestamp filename. The ADR contains decisions, context, consequences and revisions. The work log is an append-only record of the concrete work.

At every meaningful milestone and before interruption, append a dated entry with:

- Actor, provider, model identifier or explicitly named alias, and reasoning setting. Mark unavailable values as not reported. A human or deterministic script has reasoning n/a.
- Task or decision rationale in concise, reviewable terms, changed files, commands actually run and relevant SHA.
- Test/CI results, links to evidence, observed failures, unresolved risks and exact next action. Distinguish plans from actual results.
- For model changes, preserve the signatures of earlier entries. Do not copy raw prompts, private deliberations, credentials or undisclosed security details.

A model's signature is descriptive metadata, not cryptographic proof. In a controller-managed workflow, generate signatures from runtime configuration or observed provider metadata. Never infer the underlying model of a named tier.

Never modify another PR's work log. Read the matching ADR, work log and actual PR state before resuming. Use the PR's live checks and description for final evidence, avoiding an extra documentation-only CI loop. Routine automated dependency PRs retain their existing exemption. 
