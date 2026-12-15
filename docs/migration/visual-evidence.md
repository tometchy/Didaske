# Automatic visual evidence in pull requests

The normal Playwright assertions remain authoritative. The current screenshot tolerance (`maxDiffPixelRatio: 0.001`) is unchanged. Only comparisons that fail that tolerance generate visual evidence; there is no second pixel comparison and no AI image generation.

The `Publish visual comparison evidence` workflow runs after `Verify reader and corpus` or the aggregate `Verify pull request` workflow. It uses trusted default-branch code, only handles same-repository pull requests, and reads the original Playwright `*-expected.png`, `*-actual.png` and `*-diff.png` attachments from `reader-test-report`. It never executes an artifact or checks out pull-request code with the write token. Fork PRs require manual review/publication. No application deployment or baseline update is performed.

For each PR it archives the exact comparator PNGs and a manifest on a dedicated `visual-evidence/pr-<number>` branch. This avoids committing extra images to the application branch, preserves evidence after Actions artifacts expire, and provides immutable raw URLs. Keep evidence branches if their PR descriptions must remain renderable. A new accepted baseline is linked as After only when its Git blob hash matches the original failing capture. Before is linked to the PR merge base only when the reference matches; otherwise it is explicitly identified as the test reference. Missing images and missing matching failure evidence are reported, not invented.

The script replaces only the section between `<!-- didaske-visual-diffs:start -->` and `<!-- didaske-visual-diffs:end -->`. Each comparison has a one-line caption above a single three-column table: Before | Diff | After, with the original color-highlighted Playwright Diff in the middle and its source run linked in the column heading. It preserves a manually reviewed caption for the exact same reference/actual hashes; newly discovered failures get an explicit unreviewed caption. Edit that caption once the cause is understood. Never accept a baseline simply to obtain green checks. A successful rerun retains accepted failed comparisons that match the current base and head. Changes below the assertion tolerance are not reported as additional failures.

The publisher is activated when its workflow is merged into the default branch. From a trusted checkout, an authorized maintainer can also backfill a completed same-repository PR run using GitHub CLI (authenticated with `actions:read`, `contents:write`, `pull-requests:write`):

```sh
python3 scripts/publish-visual-diffs.py --repo tometchy/Didaske --run <completed-reader-or-aggregate-run-id>
```

This retrieves retained failure artifacts and updates the description without model calls. The publisher leaves test thresholds, app files and PR branches untouched. Run `python3 -m unittest discover -s tests -p test_publish_visual_diffs.py` for its focused tests. If the artifact is expired, a matching original failure image cannot be reconstructed; report the evidence gap rather than presenting a synthetic diff as Playwright output.
