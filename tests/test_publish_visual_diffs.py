import importlib.util
import io
import json
from pathlib import Path
import unittest
import zipfile

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts' / 'publish-visual-diffs.py'
if not SCRIPT.is_file():  # standalone test copy for development
    SCRIPT = Path(__file__).with_name('publish-visual-diffs.py')
spec = importlib.util.spec_from_file_location('visual_evidence', SCRIPT)
report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(report)


def fixture(*images):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as archive:
        for path, data in images:
            archive.writestr(path, data)
    return stream.getvalue()


class VisualEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.base_sha, self.head_sha, self.evidence_sha = 'a' * 40, 'b' * 40, 'c' * 40
        self.root = 'results/playwright/test-title-desktop/'
        self.path = report.PREFIX + 'desktop/pl-note.png'
        self.before = report.PNG + b'before'
        self.after = report.PNG + b'after'
        self.diff = report.PNG + b'diff'
        self.record = {
            'path': self.path, 'run': 17, 'head': self.head_sha, 'attempt': 2,
            'before': report.blob_sha(self.before), 'after': report.blob_sha(self.after), 'diff': report.blob_sha(self.diff),
        }

    def test_extract_exact_comparison_not_other_screenshots(self):
        data = fixture((self.root + 'pl-note-expected.png', self.before),
                       (self.root + 'pl-note-actual.png', self.after),
                       (self.root + 'pl-note-diff.png', self.diff),
                       (self.root + 'test-failed-1.png', report.PNG),
                       ('../untrusted.sh', b'not executed'), ('report/data/unrelated-diff.png', b'ignored'))
        records, blobs = report.parse_report(data, 17, self.head_sha, 2)
        self.assertEqual(records, [self.record])
        self.assertEqual(blobs[self.record['diff']], self.diff)
        self.assertEqual(len(blobs), 3)

    def test_missing_reference_is_explicit(self):
        records, _ = report.parse_report(fixture((self.root + 'pl-note-actual.png', self.after)), 17, self.head_sha)
        self.assertIsNone(records[0]['before'])
        self.assertIsNone(records[0]['diff'])
        section = report.render_section('owner/repo', self.base_sha, self.head_sha, self.evidence_sha,
                                        records, {}, {}, [], '')
        self.assertIn('Reference missing', section)
        self.assertIn('| Reference missing | Playwright did not produce a diff PNG for this failure. | ![After]', section)

    def test_invalid_png_rejected(self):
        with self.assertRaises(ValueError):
            report.parse_report(fixture((self.root + 'pl-note-actual.png', b'not a PNG')), 17, self.head_sha)

    def test_selection_keeps_only_relevant_failed_comparisons(self):
        base = {self.path: self.record['before'], 'unchanged': 'same'}
        head = {self.path: self.record['after'], 'unchanged': 'same'}
        unrelated = dict(self.record, path=report.PREFIX + 'phone/other.png')
        stale = dict(self.record, after='d'*40, run=16)
        records, missing = report.select_records([self.record, unrelated, stale], base, head)
        self.assertEqual(records, [self.record])
        self.assertEqual(missing, [])
        records, missing = report.select_records([self.record], base, base)
        self.assertEqual(records, [])
        records, missing = report.select_records([self.record], base, base, (17, 2))
        self.assertEqual(records, [self.record])
        self.assertEqual(report.select_records([self.record], base, base, (17, 1))[0], [])

    def test_preserve_manual_caption_and_description(self):
        marker = report.caption_marker(self.record)
        old = 'Human introduction\n' + report.START + '\n' + marker + '\nIntentional chapter heading.\n' + report.END + '\nHuman suffix'
        section = report.render_section('owner/repo', self.base_sha, self.head_sha, self.evidence_sha,
                                        [self.record], {self.path: self.record['before']},
                                        {self.path: self.record['after']}, [], old)
        updated = report.replace_section(old, section)
        self.assertIn('Intentional chapter heading.', updated)
        self.assertIn('Human introduction', updated)
        self.assertTrue(updated.endswith('Human suffix'))
        self.assertIn(f'{self.base_sha}/{self.path}', updated)
        self.assertIn(f'{self.head_sha}/{self.path}', updated)
        self.assertIn(f'{self.evidence_sha}/{report.archive_prefix(self.record)}/diff.png', updated)
        self.assertEqual(updated.count(report.START), 1)

    def test_diff_is_middle_column_and_preserves_crlf_caption(self):
        marker = report.caption_marker(self.record)
        old = 'Human introduction\r\n' + report.START + '\r\n' + marker + '\r\nReviewed change.\r\n' + report.END
        section = report.render_section('owner/repo', self.base_sha, self.head_sha, self.evidence_sha,
                                        [self.record], {self.path: self.record['before']},
                                        {self.path: self.record['after']}, [], old)
        self.assertIn('Reviewed change.\n\n| Before (test reference) | Diff · [failing CI run 17]', section)
        self.assertIn(' | After (PR head) |\n|---|---|---|', section)
        rows = [line for line in section.splitlines() if line.startswith('| ![Before]')]
        self.assertEqual(len(rows), 1)
        cells = rows[0].strip('|').split('|')
        self.assertEqual(len(cells), 3)
        for cell, label in zip(cells, ('Before', 'Diff', 'After')):
            self.assertTrue(cell.strip().startswith(f'![{label}]('))
        self.assertEqual(section.count('![Diff]('), 1)

    def test_intermediate_reference_not_mislabeled_as_base(self):
        section = report.render_section('owner/repo', self.base_sha, self.head_sha, self.evidence_sha,
                                        [self.record], {self.path: 'e'*40}, {self.path: self.record['after']}, [], '')
        self.assertIn('Before (test reference)', section)
        self.assertNotIn(f'{self.base_sha}/{self.path}', section)

    def test_changed_baseline_without_failed_report_flagged(self):
        selected, missing = report.select_records([], {self.path: self.record['before']}, {self.path: self.record['after']})
        self.assertEqual(selected, [])
        self.assertEqual(missing, [self.path])

    def test_malformed_markers_refused(self):
        with self.assertRaises(ValueError):
            report.replace_section('intro\n' + report.START, 'new')

    def test_large_evidence_tree_is_batched_before_ref_publication(self):
        calls = []
        class Fake(report.GitHub):
            def api(self, endpoint, method="GET", data=None, **kwargs):
                calls.append((endpoint, method, data))
                if endpoint == "git/commits/old":
                    return {"tree": {"sha": "original-tree"}}
                if endpoint == "git/trees":
                    return {"sha": f"tree-{sum(c[0] == endpoint for c in calls)}"}
                if endpoint == "git/commits":
                    return {"sha": "complete-commit"}
                if endpoint == "git/refs/heads/visual-evidence/pr-87":
                    return {}
                raise AssertionError(endpoint)

            def put_blob(self, data, expected=None):
                return expected or report.blob_sha(data)

        gh = Fake("owner/repo")
        records = [dict(self.record, path=f"{report.PREFIX}desktop/pl-test-{i}.png")
                   for i in range(10)]
        manifest = {"records": records, "paired_runs": {}}
        result = gh.write_evidence("visual-evidence/pr-87", "old", manifest, records, {})
        self.assertEqual(result, "complete-commit")
        trees = [data for endpoint, _, data in calls if endpoint == "git/trees"]
        self.assertEqual([len(tree["tree"]) for tree in trees], [12, 12, 7])
        self.assertEqual([tree["base_tree"] for tree in trees],
                         ["original-tree", "tree-1", "tree-2"])
        self.assertEqual(calls[-2][0], "git/commits")
        self.assertEqual(calls[-2][2]["tree"], "tree-3")
        self.assertEqual(calls[-1][0], "git/refs/heads/visual-evidence/pr-87")
        self.assertEqual(calls[-1][2], {"sha": "complete-commit", "force": False})

    def test_forks_not_eligible(self):
        run = {'name': 'Verify reader and corpus', 'event': 'pull_request', 'head_repository': {'full_name': 'fork/repo'}}
        self.assertFalse(report.eligible(run, 'owner/repo'))
        run['head_repository']['full_name'] = 'owner/repo'
        self.assertTrue(report.eligible(run, 'owner/repo'))


class PairedEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.base, self.head, self.integrated, self.evidence = 'a'*40, 'b'*40, 'c'*40, 'd'*40
        self.meta = {"version":1,"run":17,"attempt":1,"base":self.base,"head":self.head,
                     "integrated":self.integrated,"tolerance":0.001,
                     "cases":[{"project":p,"name":l+"-first-chapter-next-top","changed":p=="phone" and l=="pl"}
                              for p in ("desktop","phone") for l in ("pl","en")]}
        self.dir = "pairs/phone/pl-first-chapter-next-top"
        self.images = [(self.dir+"/"+kind+".png",report.PNG+kind.encode()) for kind in ("before","diff","after")]

    def data(self):
        return fixture(("manifest.json",json.dumps(self.meta).encode()),*self.images)

    def test_pairs_publish_when_only_geometry_changes(self):
        summary, records, blobs = report.parse_paired_report(self.data(),17,self.head)
        self.assertEqual((summary["checked"],summary["changed"]),(4,1))
        self.assertEqual(len(blobs),3)
        report.validate_pair_summary("17-1",summary,records)
        section=report.render_paired_section("owner/repo",self.evidence,summary,records,"")
        self.assertIn("Independent of test success",section)
        self.assertIn("pl-first-chapter-next-top · phone",section)
        self.assertNotIn("en-first-chapter-next-top",section)
        row=next(x for x in section.splitlines() if x.startswith("| ![Before]"))
        self.assertLess(row.index("![Before]"),row.index("![Diff]"))
        self.assertLess(row.index("![Diff]"),row.index("![After]"))
        self.assertIn(self.evidence,row)
        self.assertEqual(report.select_records(records,{},{}),([],[]))

    def test_zero_changes_and_complete_inventory(self):
        for c in self.meta["cases"]: c["changed"]=False
        self.images=[]
        summary, records, blobs = report.parse_paired_report(self.data(),17,self.head)
        self.assertEqual((summary["checked"],summary["changed"]),(4,0))
        self.assertEqual(records,[])
        self.assertEqual(blobs,{})
        self.meta["cases"].pop()
        with self.assertRaises(ValueError): report.parse_paired_report(self.data(),17,self.head)

    def test_reject_stale_head_attempt_and_missing_diff(self):
        for run,head,attempt in [(18,self.head,1),(17,'e'*40,1),(17,self.head,2)]:
            with self.assertRaises(ValueError): report.parse_paired_report(self.data(),run,head,attempt)
        summary, records, _ = report.parse_paired_report(self.data(),17,self.head,2,allow_prior_attempt=True)
        self.assertEqual(summary["attempt"],1)
        self.assertTrue(all(record["attempt"]==1 for record in records))
        for run, head in [(18,self.head),(17,'e'*40)]:
            with self.assertRaises(ValueError):
                report.parse_paired_report(self.data(),run,head,2,allow_prior_attempt=True)
        self.meta["attempt"]=3
        with self.assertRaises(ValueError):
            report.parse_paired_report(self.data(),17,self.head,2,allow_prior_attempt=True)
        self.meta["attempt"]=1
        self.images.pop()
        with self.assertRaises(ValueError): report.parse_paired_report(self.data(),17,self.head)

    def test_reject_unsafe_or_unexpected_entry(self):
        self.images.append(("../script.sh",b'untrusted'))
        with self.assertRaises(ValueError): report.parse_paired_report(self.data(),17,self.head)

    def test_size_limit_gallery_and_existing_sections_preserved(self):
        summary,records,_=report.parse_paired_report(self.data(),17,self.head)
        old="human intro\n"+report.START+"\nlegacy failures\n"+report.END
        section=report.render_paired_section('owner/repo',self.evidence,summary,records,old,0)
        updated=report.replace_section(old,section,report.PAIR_START,report.PAIR_END)
        self.assertIn("showing 0 of 1",updated)
        self.assertIn("paired-gallery/17-1.md",updated)
        self.assertIn("legacy failures",updated)
        self.assertIn("human intro",updated)

    def test_publisher_reuses_archived_pair_when_rerun_retains_prior_attempt_artifact(self):
        case=self
        stamp="2026-12-22T10:00:00Z"
        summary,records,_=report.parse_paired_report(self.data(),17,self.head,1)
        pr={"number":76,"state":"open","merged_at":None,"created_at":stamp,
            "head":{"repo":{"full_name":"owner/repo"},"sha":self.head},
            "base":{"sha":self.base,"ref":"master","repo":{"full_name":"owner/repo"}},"body":"Human description"}
        event={"id":17,"name":"Verify pull request","event":"pull_request","conclusion":"success",
               "head_repository":{"full_name":"owner/repo"},"head_branch":"codex/test","head_sha":self.head,
               "run_attempt":2,"created_at":stamp,"pull_requests":[{"number":76}]}
        manifest={"version":1,"records":records,"processed":[],"attempts":{},"paired_runs":{"17-1":summary}}

        class Fake:
            repo="owner/repo"
            updated=None
            def api(self,endpoint,method="GET",data=None,**kwargs):
                if endpoint=="actions/runs/17": return event
                if endpoint==f"git/commits/{case.integrated}": return {"parents":[{"sha":case.base},{"sha":case.head}]}
                if endpoint.startswith("compare/"): return {"merge_base_commit":{"sha":case.base}}
                if endpoint=="git/ref/heads/master": return {"object":{"sha":pr["base"]["sha"]}}
                if endpoint=="pulls/76":
                    if method=="PATCH": self.updated=data["body"]; return pr
                    return pr
                raise AssertionError(endpoint)
            def pages(self,endpoint,key=None):
                return [pr] if endpoint.startswith("pulls?") else [event]
            def read_evidence(self,number):
                return "visual-evidence/pr-76","evidence-sha",manifest
            def report(self,run,name="reader-test-report"):
                if name=="paired-visual-evidence": return case.data()
                raise AssertionError("Passing run should not fetch failed assertions")
            def write_evidence(self,*args):
                raise AssertionError("The archived attempt must not be rewritten")
            def baseline_hashes(self,commit): return {}

        gh=Fake()
        report.publish(gh,17)
        self.assertIn("Human description",gh.updated or "")
        self.assertIn("paired-gallery/17-1.md",gh.updated or "")
        self.assertIn("4 views compared",gh.updated or "")
        self.assertIn("attempt 1",gh.updated or "")
        self.assertIn(f"current master `{case.base}`",gh.updated or "")
        pr["base"]["sha"]='e'*40
        pr["body"]=gh.updated.replace("Unreviewed: actual base/integrated build difference above visual tolerance.", "Reviewed by maintainer.")
        gh.updated=None
        report.publish(gh,17)
        self.assertIn("No complete paired capture matches the current PR revision",gh.updated or "")
        self.assertNotIn("paired-gallery/17-1.md",gh.updated or "")
        self.assertNotIn("![Before]",gh.updated or "")
        self.assertIn("Reviewed by maintainer.",report.captions_from(gh.updated).values())

    def test_scheduled_refresh_never_displays_stale_master_or_head(self):
        summary,records,_=report.parse_paired_report(self.data(),17,self.head)
        body=report.render_paired_section("owner/repo",self.evidence,summary,records,"")
        body=body.replace("Unreviewed: actual base/integrated build difference above visual tolerance.","Reviewed manually.")
        manifest={"records":records,"paired_runs":{"17-1":summary},"attempts":{}}
        pr={"number":76,"state":"open","head":{"sha":self.head,"repo":{"full_name":"owner/repo"}},
            "base":{"ref":"master","sha":self.base,"repo":{"full_name":"owner/repo"}},"body":body}
        case=self

        class Fake:
            repo="owner/repo"
            updated=None
            live="e"*40
            def pages(self,endpoint,key=None):
                return [pr] if endpoint.startswith("pulls?") else []
            def read_evidence(self,number):
                return "visual-evidence/pr-76",case.evidence,manifest
            def baseline_hashes(self,commit):
                return {}
            def api(self,endpoint,method="GET",data=None,**kwargs):
                if endpoint=="git/ref/heads/master": return {"object":{"sha":self.live}}
                if endpoint.startswith("compare/"): return {"merge_base_commit":{"sha":case.base}}
                if endpoint=="pulls/76":
                    if method=="PATCH": self.updated=data["body"]
                    return pr
                raise AssertionError(endpoint)

        gh=Fake()
        report.refresh_open(gh)
        self.assertNotIn("![Before]",gh.updated)
        self.assertIn("Waiting for actual master",gh.updated)
        self.assertIn(gh.live,gh.updated)
        self.assertIn("Reviewed manually.",report.captions_from(gh.updated).values())
        # New head but old artifact: never keep the old before/after table.
        gh.live=case.base
        pr["head"]["sha"]="f"*40
        gh.updated=None
        report.refresh_open(gh)
        self.assertNotIn("![Before]",gh.updated)
        self.assertIn(pr["head"]["sha"],gh.updated)

    def test_current_failure_without_paired_capture_survives_refresh(self):
        ref=report.PREFIX+"desktop/example.png"
        record={"path":ref,"run":17,"head":self.head,"attempt":1,
                "before":"1"*40,"after":"2"*40,"diff":"3"*40}
        manifest={"records":[record],"paired_runs":{},"attempts":{"17":1}}
        pr={"number":76,"state":"open","head":{"sha":self.head,"repo":{"full_name":"owner/repo"}},
            "base":{"ref":"master","sha":self.base,"repo":{"full_name":"owner/repo"}},
            "body":"Human\n"+report.START+"\nold\n"+report.END}
        run={"id":17,"conclusion":"failure","name":"Verify pull request","event":"pull_request","head_sha":self.head,
             "head_repository":{"full_name":"owner/repo"},"pull_requests":[{"number":76,"base":{"sha":self.base},"head":{"sha":self.head}}]}
        case=self

        class Fake:
            repo="owner/repo"
            updated=None
            def pages(self,endpoint,key=None):
                return [pr] if endpoint.startswith("pulls?") else [run]
            def read_evidence(self,number):
                return "visual-evidence/pr-76",case.evidence,manifest
            def baseline_hashes(self,commit):
                return {}
            def api(self,endpoint,method="GET",data=None,**kwargs):
                if endpoint=="git/ref/heads/master": return {"object":{"sha":case.base}}
                if endpoint.startswith("compare/"): return {"merge_base_commit":{"sha":case.base}}
                if endpoint=="pulls/76":
                    if method=="PATCH": self.updated=data["body"]
                    return pr
                raise AssertionError(endpoint)
        gh=Fake()
        report.refresh_open(gh)
        self.assertIn("Waiting for actual master",gh.updated)
        self.assertIn("Before (test reference)",gh.updated)
        self.assertIn("failing CI run 17",gh.updated)

    def test_actual_pairs_appear_before_frozen_references(self):
        text="Intro\n"+report.START+"\nfrozen\n"+report.END+"\nManual section\n"+report.PAIR_START+"\nactual\n"+report.PAIR_END
        reordered=report.prioritize_pairs(text)
        self.assertLess(reordered.index(report.PAIR_START),reordered.index(report.START))
        self.assertIn("Manual section",reordered)
        self.assertTrue(reordered.startswith("Intro"))

    def test_publisher_handles_success_already_merged(self):
        case=self
        stamp="2026-12-22T10:00:00Z"
        pr={"number":76,"state":"closed","merged_at":"2026-12-22T10:15:00Z","created_at":stamp,
            "head":{"repo":{"full_name":"owner/repo"},"sha":self.head},
            "base":{"sha":self.base,"ref":"master","repo":{"full_name":"owner/repo"}},"body":"Human description"}
        event={"id":17,"name":"Verify pull request","event":"pull_request","conclusion":"success",
               "head_repository":{"full_name":"owner/repo"},"head_branch":"codex/test","head_sha":self.head,
               "run_attempt":1,"created_at":stamp,"pull_requests":[{"number":76}]}
        class Fake:
            repo="owner/repo"
            updated=None
            def api(self,endpoint,method="GET",data=None,**kwargs):
                if endpoint=="actions/runs/17": return event
                if endpoint==f"git/commits/{case.integrated}": return {"parents":[{"sha":case.base},{"sha":case.head}]}
                if endpoint.startswith("compare/"): return {"merge_base_commit":{"sha":case.base}}
                if endpoint=="git/ref/heads/master": return {"object":{"sha":pr["base"]["sha"]}}
                if endpoint=="pulls/76":
                    if method=="PATCH": self.updated=data["body"]; return pr
                    return pr
                raise AssertionError(endpoint)
            def pages(self,endpoint,key=None):
                return [pr] if endpoint.startswith("pulls?") else [event]
            def read_evidence(self,number):
                return "visual-evidence/pr-76",None,{"version":1,"records":[],"attempts":{},"paired_runs":{}}
            def report(self,run,name="reader-test-report"):
                if name=="paired-visual-evidence": return case.data()
                raise AssertionError("Passing run should not fetch failed assertions")
            def write_evidence(self,branch,old,manifest,records,blobs):
                case.assertEqual(len(records),1)
                case.assertEqual(len(blobs),3)
                return case.evidence
            def baseline_hashes(self,commit): return {}
        gh=Fake()
        report.publish(gh,17)
        self.assertIn("Human description",gh.updated)
        self.assertIn("pl-first-chapter-next-top",gh.updated)
        self.assertIn("1 changed above",gh.updated)


if __name__ == '__main__':
    unittest.main()

