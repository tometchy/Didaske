import importlib.util
import io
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
        self.assertIn('Reviewed change.\n\n| Before (PR base) | Diff · [failing CI run 17]', section)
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

    def test_forks_not_eligible(self):
        run = {'name': 'Verify reader and corpus', 'event': 'pull_request', 'head_repository': {'full_name': 'fork/repo'}}
        self.assertFalse(report.eligible(run, 'owner/repo'))
        run['head_repository']['full_name'] = 'owner/repo'
        self.assertTrue(report.eligible(run, 'owner/repo'))


if __name__ == '__main__':
    unittest.main()
