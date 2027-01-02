# Automatic visual evidence in pull requests

The normal Playwright assertions remain authoritative. The current screenshot tolerance (`maxDiffPixelRatio: 0.001`) is unchanged. There are two distinct evidence streams, with no AI image generation:
- **Regression assertions:** the original Playwright failed expected/actual/diff PNGs, retained and reviewed exactly as before.
- **Base / integrated PR comparisons:** the desktop Lighthouse job already builds the exact PR base and integrated checkout. After performance measurements, Playwright visits the same semantic states on both builds in fresh isolated browser contexts, in PL/EN and desktop/phone. The pinned Playwright PNG comparator uses the existing assertion options. Changed pairs above tolerance are archived even when every assertion passes; unchanged pairs are counted but not published as images. The paired capture is a required execution within the existing performance group; intended differences do not fail it, but missing views, unstable captures or invalid comparator output do.

The inventory in `scripts/paired-visual-cases.cjs` includes the first chapter's top and bottom next-chapter controls (PR #76), reading positions, search idle/focused/results, footnote docks/modal, tabs, Greek study, dictionary, literature, tags, help and application. It is representative, not exhaustive of every possible corpus page or account state. Add a case when changing an uncovered view. All 23 scenarios run in both locales and both viewport profiles (92 comparisons); after an inventory expansion the manifest reports the actual count. The comparison never updates regression baselines. Both builds run only on local loopback; browser requests to external sites are blocked.

The `Publish visual comparison evidence` workflow runs after `Verify reader and corpus` or the aggregate `Verify pull request` workflow. It uses trusted default-branch code, only handles same-repository pull requests (including recently merged ones for which the completed run belongs to the final PR head), and reads the original Playwright `*-expected.png`, `*-actual.png` and `*-diff.png` attachments from `reader-test-report`. The small `reader-test-report` contains original comparator PNGs and the test summary; the full `reader-test-diagnostics` artifact retains logs, traces and HTML reports. Legacy full reports have a separate bounded ZIP download limit; the original per-image and cumulative PNG extraction limits remain unchanged. The paired artifact is named `paired-visual-evidence`; the publisher validates its complete inventory, run/attempt, exact PR head and integrated commit parents, bounded PNGs and paths. It never executes an artifact or checks out pull-request code with the write token. Fork PRs require manual review/publication. No application deployment or baseline update is performed.

For each PR it archives the exact comparator PNGs and a manifest on a dedicated `visual-evidence/pr-<number>` branch. This avoids committing extra images to the application branch, preserves evidence after Actions artifacts expire, and provides immutable raw URLs. Keep evidence branches if their PR descriptions must remain renderable. A new accepted baseline is linked as After only when its Git blob hash matches the original failing capture. A frozen Before reference is linked to the immutable PR merge-base PNG only when the exact blob matches, and is always labeled as a test reference, never a capture of the live master build. The separate actual master / integrated PR gallery is displayed first. Missing images and missing matching failure evidence are reported, not invented.

The script replaces only its managed sections: paired evidence between `<!-- didaske-paired-visual-diffs:start -->` and `<!-- didaske-paired-visual-diffs:end -->`, and failed assertions between `<!-- didaske-visual-diffs:start -->` and `<!-- didaske-visual-diffs:end -->`. Each comparison has a one-line caption above a single three-column table: Before | Diff | After, with the original color-highlighted Playwright Diff in the middle and its source run linked in the column heading. It preserves a manually reviewed caption for the exact same reference/actual hashes; newly discovered failures get an explicit unreviewed caption. Edit that caption once the cause is understood. Never accept a baseline simply to obtain green checks. A successful rerun retains accepted failed comparisons that match the current base and head. Changes below the assertion tolerance are not reported. The paired gallery always contains every changed pair; if GitHub’s description limit is reached, the description embeds as many pairs as fit and explicitly links the complete immutable gallery, preserving required failed assertions.

The publisher reads the live master ref immediately before rendering and
again before updating the description. An actual comparison may be displayed
only if the archived capture's exact base and PR head match the current refs
and its integration parents were validated. The master push and 15-minute
freshness sweep (also manually dispatchable) hides stale image tables while
waiting for fresh integrated CI; it does not fabricate a new Before, re-run
CI, move branches or weaken merge checks. The existing branch reconciler
updates ready PRs and AIStaff owns its drafts. Merged PRs preserve their
historical integration, not the later master. Human captions for hidden pairs
are retained in a bounded description cache and restored for matching images.
The normal failed-assertion tables remain separate, including exact current
failures when no independent pair is available.

The publisher is activated when its workflow is merged into the default branch. From a trusted checkout, an authorized maintainer can also backfill a completed same-repository PR run using GitHub CLI (authenticated with `actions:read`, `contents:write`, `pull-requests:write`):

```sh
python3 scripts/publish-visual-diffs.py --repo tometchy/Didaske --run <completed-reader-or-aggregate-run-id>
```

To sweep open descriptions without downloading new artifacts:

```sh
python3 scripts/publish-visual-diffs.py --repo tometchy/Didaske --refresh-open
```

This retrieves retained failure and paired artifacts and updates the description without model calls. The publisher leaves test thresholds, app files and PR branches untouched. Run `python3 -m unittest discover -s tests -p test_publish_visual_diffs.py` for its focused tests. If an artifact is expired or predates paired capture (including PR #76), the publisher cannot reconstruct it; do not present invented evidence. The first implementation PR can generate its pair artifact but the trusted default-branch publisher understands the new format only after this PR merges.

