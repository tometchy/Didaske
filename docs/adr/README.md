# Architecture and development decision records

The owner declared the migration phase complete on 16 December 2026. Didaske is now maintained through independent development PRs. Historical migration evidence and applicable security, editorial, device, CI and release gates remain available; the end of the migration phase does not waive them.

## One independent record per development PR

- Every human- or agent-authored development PR creates its own Markdown ADR in this directory (including fixes, documentation and maintenance). Routine automated dependency PRs retain their bot-generated history and do not require manual ADRs; a human/agent remediation PR does.
- Use only a UTC timestamp as the filename, with milliseconds: `YYYY-MM-DDTHH-MM-SS.mmmZ.md`. Generate it when creating the record (for example `2026-12-16T18-51-00.123Z.md`); check existing paths and regenerate on collision. No sequential IDs, title slugs, shared counter, or manually maintained index. Put a descriptive title inside the file.
- The PR owns its own ADR and matching `docs/worklog/<same timestamp>.md`. Keep decisions and their append-only signed revisions in the ADR. Record implementation steps, commands, actual results, failures, next actions and evidence in the work log. Do not edit records owned by other PRs. After merge, records are immutable; supersede a decision in a new ADR with a link to the previous record.
- Start a fresh task from the owner's request or an actionable open issue/PR, not historical checkpoint instructions. On resumption of the same PR, read its own ADR and work log and check actual Git/CI state. Use the PR description and live checks for the final verification of the commit containing the ADR, avoiding a never-ending documentation-only CI loop.
- Preserve the dependency/security exception-only policy and all applicable release gates. Do not record credentials, private notes or undisclosed security details.

## Record structure

Use a title followed by Context, Decision / change, Consequences and references to verification. Every new or amended decision must have a dated signature identifying the actor, provider, model and reasoning setting. Append revisions rather than silently rewriting decisions. Use the separate work log for concrete steps, commands, tested SHA, test results, failures, evidence links and exact next action. See [work log policy](../worklog/README.md). Neither record is merge or deployment approval.

## History

The timestamped records imported from the former migration checkpoint preserve every original top-level section, with the original title and evidence. Import timestamps identify files, not historical decision dates; use the dates in the original text. The original source is [pinned in Git history](https://github.com/tometchy/Didaske/blob/571fa301a29620c772ef700774bf827e4d09e70e/docs/migration/progress.md). The [original architecture decisions](../migration/decisions.md) and [migration documentation](../migration/README.md) remain historical references. There is no shared progress log or mutable ADR index.
