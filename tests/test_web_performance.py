"""The mandatory gate must detect regressions and reject incomplete measurements."""
import copy
import importlib.util
import pathlib
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "scripts/check-web-performance.py"
SPEC = importlib.util.spec_from_file_location("web_performance", SCRIPT)
web = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(web)
CONFIG = web.read(web.CONFIG)


class WebPerformanceGateTests(unittest.TestCase):
    def sample(self):
        return {
            "scores": dict(performance=.95, accessibility=1, seo=1, **{"best-practices": 1}),
            "metrics": {
                "first-contentful-paint": 1500,
                "largest-contentful-paint": 2400,
                "speed-index": 2500,
                "total-blocking-time": 20,
                "cumulative-layout-shift": .01,
                "total-byte-weight": 300000,
            },
            "audits": {"document-title": 1, "color-contrast": 1, "image-aspect-ratio": 1}
        }

    def check(self, base, head):
        return web.check_pair(base, head, CONFIG, "home", "mobile")

    def test_identical_and_small_noise_pass(self):
        base = self.sample()
        head = copy.deepcopy(base)
        head["metrics"]["largest-contentful-paint"] += 50
        head["scores"]["performance"] -= .01
        self.assertEqual(self.check(base, head), [])

    def test_all_timing_and_payload_regressions_fail(self):
        for metric, budget in CONFIG["metrics"].items():
            with self.subTest(metric=metric):
                base = self.sample()
                head = copy.deepcopy(base)
                value = base["metrics"][metric]
                head["metrics"][metric] += max(budget["absolute"], value * budget["relative"]) + 1
                self.assertTrue(any(metric in e for e in self.check(base, head)))

    def test_all_category_regressions_fail(self):
        for name in CONFIG["categories"]:
            with self.subTest(name=name):
                base = self.sample()
                head = copy.deepcopy(base)
                head["scores"][name] -= .1
                self.assertTrue(any(name in e for e in self.check(base, head)))

    def test_previously_passing_audit_fails_even_with_same_category_score(self):
        for audit in self.sample()["audits"]:
            with self.subTest(audit=audit):
                base = self.sample()
                head = copy.deepcopy(base)
                head["audits"][audit] = 0
                self.assertTrue(any(audit in e for e in self.check(base, head)))

    def test_critical_seo_cannot_become_not_applicable(self):
        base = self.sample()
        head = copy.deepcopy(base)
        head["audits"]["document-title"] = None
        self.assertTrue(any("document-title" in e for e in self.check(base, head)))

    def test_absolute_limit_fails_even_without_relative_regression(self):
        base = self.sample()
        base["metrics"]["largest-contentful-paint"] = 4500
        self.assertTrue(any("absolute limit" in e for e in self.check(base, base)))

    def test_incomplete_or_invalid_reports_fail(self):
        with self.assertRaises(ValueError):
            web.summarize([], CONFIG, "home", "mobile")
        for invalid in [None, float("nan"), True, "100"]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                web.number(invalid, "measurement")

    def test_payload_budget(self):
        self.assertFalse(web.regression(100000, 104000, CONFIG["assets"]["scriptGzipBytes"]))
        self.assertTrue(web.regression(100000, 106000, CONFIG["assets"]["scriptGzipBytes"]))


if __name__ == "__main__":
    unittest.main()
